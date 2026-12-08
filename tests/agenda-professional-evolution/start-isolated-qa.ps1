param([Parameter(Mandatory)][string]$SupabaseCli, [switch]$ApplyMigrations, [switch]$Candidate)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$instance = if ($Candidate) { 'aruka-agenda-qa-final' } else { 'aruka-agenda-qa' }
$offset = if ($Candidate) { -10000 } else { 0 }
$dbPort = 55422 + $offset
$authPort = 55425 + $offset
$restPort = 55426 + $offset
$db = "$instance-db"
$net = "$instance-net"
$volume = "$instance-data"
$auth = "$instance-auth"
$rest = "$instance-rest"
$storage = "$instance-storage"
$scope = 'aruka.scope=agenda-qa'

function Invoke-Docker {
  docker @args
  if ($LASTEXITCODE -ne 0) { throw "Docker command failed (exit $LASTEXITCODE)." }
}

function Assert-QAContainer([string]$Name, [int]$Port, [int]$InternalPort) {
  $info = (Invoke-Docker inspect $Name | ConvertFrom-Json)[0]
  if ($info.Config.Labels.'aruka.scope' -ne 'agenda-qa' -or $info.HostConfig.NetworkMode -ne $net) {
    throw "Unexpected QA container identity: $Name"
  }
  if ($Port) {
    $binding = @($info.HostConfig.PortBindings."${InternalPort}/tcp")
    if ($binding.Count -ne 1 -or $binding[0].HostIp -ne '127.0.0.1' -or $binding[0].HostPort -ne "$Port") {
      throw "Unexpected QA port binding: $Name"
    }
  }
  if ($Name -eq $db -and $volume -notin $info.Mounts.Name) { throw 'QA database volume mismatch.' }
}

if ((Invoke-Docker context show) -notin @('default', 'desktop-linux')) { throw 'Local Docker context required.' }
$images = @{
  postgres = 'public.ecr.aws/supabase/postgres:17.6.1.143'
  auth = 'public.ecr.aws/supabase/gotrue:v2.192.0'
  rest = 'public.ecr.aws/supabase/postgrest:v14.14'
  storage = 'public.ecr.aws/supabase/storage-api:v1.62.5'
}
$images.Values | ForEach-Object { Invoke-Docker image inspect $_ | Out-Null }
$containers = @(Invoke-Docker ps -a --format '{{.Names}}')
if ($db -notin $containers) {
  if ($net -in (Invoke-Docker network ls --format '{{.Name}}')) {
    $networkInfo = (Invoke-Docker network inspect $net | ConvertFrom-Json)[0]
    if ($networkInfo.Labels.'aruka.scope' -ne 'agenda-qa' -or $networkInfo.Containers.PSObject.Properties.Count -gt 0) {
      throw 'QA network identity or dependencies could not be verified.'
    }
  } else {
    Invoke-Docker network create --label $scope $net | Out-Null
  }
  if ($volume -in (Invoke-Docker volume ls --format '{{.Name}}')) {
    $volumeInfo = (Invoke-Docker volume inspect $volume | ConvertFrom-Json)[0]
    if ($volumeInfo.Labels.'aruka.scope' -ne 'agenda-qa') { throw 'QA volume identity could not be verified.' }
  } else {
    Invoke-Docker volume create --label $scope $volume | Out-Null
  }
  $env:POSTGRES_PASSWORD = [guid]::NewGuid().ToString('N')
  $env:JWT_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
  Invoke-Docker run -d --pull=never --name $db --label $scope --network $net -p "127.0.0.1:${dbPort}:5432" -v "${volume}:/var/lib/postgresql/data" -e POSTGRES_PASSWORD -e JWT_SECRET -e POSTGRES_DB=postgres $images.postgres | Out-Null
}
Assert-QAContainer $db $dbPort 5432
for ($attempt = 0; $attempt -lt 45; $attempt++) {
  docker exec $db pg_isready -q -h 127.0.0.1 -U postgres -d postgres
  if ($LASTEXITCODE -eq 0) { break }
  Start-Sleep -Seconds 1
}
if ($LASTEXITCODE -ne 0) { throw 'QA database did not become ready on its isolated network.' }
$pw = (Invoke-Docker exec $db printenv POSTGRES_PASSWORD).Trim()
$jwt = (Invoke-Docker exec $db printenv JWT_SECRET).Trim()
if ($pw -notmatch '^[0-9a-f]{32}$' -or $jwt -notmatch '^[0-9a-f]{64}$') { throw 'Unexpected QA credential format.' }

# The official image initializes the platform roles. Set credentials only in
# the isolated cluster for the official API containers to connect over TCP.
@'
alter role supabase_auth_admin password :'qa_password';
alter role supabase_storage_admin password :'qa_password';
alter role authenticator password :'qa_password';
'@ | docker exec -i $db sh -c 'psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -v qa_password="$POSTGRES_PASSWORD"'
if ($LASTEXITCODE -ne 0) { throw 'QA platform role setup failed.' }

$env:GOTRUE_DB_DATABASE_URL = "postgres://supabase_auth_admin:${pw}@${db}:5432/postgres"
$env:GOTRUE_JWT_SECRET = $jwt
if ($auth -notin $containers) {
  Invoke-Docker run -d --pull=never --name $auth --label $scope --network $net -p "127.0.0.1:${authPort}:9999" -e GOTRUE_DB_DATABASE_URL -e GOTRUE_JWT_SECRET -e "API_EXTERNAL_URL=http://127.0.0.1:$authPort" -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_SITE_URL=http://127.0.0.1:45173 -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true $images.auth | Out-Null
}
$env:PGRST_DB_URI = "postgres://authenticator:${pw}@${db}:5432/postgres"
$env:PGRST_JWT_SECRET = $jwt
if ($rest -notin $containers) {
  Invoke-Docker run -d --pull=never --name $rest --label $scope --network $net -p "127.0.0.1:${restPort}:3000" -e PGRST_DB_URI -e PGRST_JWT_SECRET -e PGRST_DB_SCHEMAS=public -e 'PGRST_DB_EXTRA_SEARCH_PATH=public,extensions' -e PGRST_DB_ANON_ROLE=anon -e PGRST_DB_MAX_ROWS=1000 $images.rest | Out-Null
}
$env:DATABASE_URL = "postgres://supabase_storage_admin:${pw}@${db}:5432/postgres"
$env:AUTH_JWT_SECRET = $jwt
if ($storage -notin $containers) {
  Invoke-Docker run -d --pull=never --name $storage --label $scope --network $net -e DATABASE_URL -e AUTH_JWT_SECRET -e ANON_KEY=local-unused -e SERVICE_KEY=local-unused -e "POSTGREST_URL=http://${rest}:3000" -e STORAGE_BACKEND=file -e FILE_STORAGE_BACKEND_PATH=/tmp/agenda-qa-storage -e FILE_SIZE_LIMIT=52428800 -e TENANT_ID=agenda-qa -e REGION=local -e GLOBAL_S3_BUCKET=agenda-qa $images.storage | Out-Null
}
Assert-QAContainer $auth $authPort 9999
Assert-QAContainer $rest $restPort 3000
Assert-QAContainer $storage 0 0
foreach ($entry in @(
  @{ Container = $auth; Key = 'GOTRUE_DB_DATABASE_URL' },
  @{ Container = $rest; Key = 'PGRST_DB_URI' },
  @{ Container = $storage; Key = 'DATABASE_URL' }
)) {
  $service = (Invoke-Docker inspect $entry.Container | ConvertFrom-Json)[0]
  $prefix = $entry.Key + '='
  $setting = $service.Config.Env | Where-Object { $_.StartsWith($prefix) } | Select-Object -First 1
  $uri = [uri]$setting.Substring($prefix.Length)
  if ($uri.Host -ne $db -or $uri.AbsolutePath -ne '/postgres' -or $uri.Port -ne 5432) {
    throw "Unexpected database destination: $($entry.Container)"
  }
}
Write-Output "QA isolation verified ($instance). PostgreSQL $dbPort, Auth $authPort, PostgREST $restPort."
if (!$ApplyMigrations) { return }

for ($attempt = 0; $attempt -lt 25; $attempt++) {
  $state = Invoke-Docker exec $db psql -U postgres -d postgres -Atc "select to_regclass('storage.buckets') is not null"
  if ($state -eq 't') { break }
  Start-Sleep -Seconds 1
}
if ($state -ne 't') { throw 'Official Storage bootstrap did not create storage.buckets.' }
$temp = [IO.Path]::GetTempPath()
$work = Join-Path $temp ('aruka-agenda-qa-' + [guid]::NewGuid().ToString('N'))
$migrations = Join-Path $work 'supabase/migrations'
New-Item -ItemType Directory -Path $migrations -Force | Out-Null
try {
  $baseline = '20260716090000_baseline_aruka_v1.sql'
  Copy-Item -LiteralPath (Join-Path $root "supabase/reference-baselines/$baseline") -Destination (Join-Path $migrations $baseline)
  Get-ChildItem -LiteralPath (Join-Path $root 'supabase/migrations') -Filter '*.sql' |
    Copy-Item -Destination $migrations
  Set-Content -LiteralPath (Join-Path $work 'supabase/config.toml') -Value 'project_id = "aruka-agenda-qa"' -Encoding ascii
  $target = "postgresql://postgres:${pw}@127.0.0.1:${dbPort}/postgres?sslmode=disable"
  $targetUri = [uri]$target
  if (!$targetUri.IsLoopback -or $targetUri.Port -ne $dbPort -or $targetUri.AbsolutePath -ne '/postgres') {
    throw 'QA migration URL must use the verified PostgreSQL loopback port.'
  }
  $ErrorActionPreference = 'Continue'
  try {
    & $SupabaseCli --workdir $work migration up --db-url $target 2>&1 |
      ForEach-Object { "$_".Replace($pw, '[local credential]') }
    $migrationExit = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = 'Stop'
  }
  if ($migrationExit -ne 0) { throw "QA migration up failed (exit $migrationExit)." }
  $expected = @(Get-ChildItem -LiteralPath $migrations -Filter '*.sql' | ForEach-Object { $_.BaseName.Split('_')[0] } | Sort-Object)
  $applied = @(Invoke-Docker exec $db psql -U postgres -d postgres -Atc 'select version from supabase_migrations.schema_migrations order by version')
  if (Compare-Object $expected $applied) { throw 'QA migration history differs from repository chain.' }
  Write-Output "Migration history verified: $($applied.Count) versions through $($applied[-1])."
} finally {
  $resolved = (Resolve-Path -LiteralPath $work).Path
  $parent = [IO.Path]::GetFullPath($temp).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
  if ($resolved.StartsWith($parent, [StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Leaf $resolved) -match '^aruka-agenda-qa-[a-f0-9]{32}$') {
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
