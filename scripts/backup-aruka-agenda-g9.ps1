$ErrorActionPreference = 'Stop'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$project = 'vrizeuhuhvtvbrmtvdik'
$image = 'public.ecr.aws/supabase/postgres:17.6.1.143'
$link = (Get-Content -Raw -LiteralPath (Join-Path $repo 'supabase/.temp/project-ref')).Trim()
$pooler = [uri](Get-Content -Raw -LiteralPath (Join-Path $repo 'supabase/.temp/pooler-url')).Trim()
if ($link -ne $project -or $pooler.Scheme -notin @('postgres', 'postgresql') -or
    $pooler.UserInfo -ne "postgres.$project" -or $pooler.DnsSafeHost -ne 'aws-1-us-east-2.pooler.supabase.com' -or
    $pooler.Port -ne 5432 -or $pooler.AbsolutePath -ne '/postgres') {
  throw 'A conexão vinculada diverge do projeto de produção autorizado.'
}

function Invoke-BackupDocker {
  docker @args
  if ($LASTEXITCODE -ne 0) { throw "Falha no cliente PostgreSQL. Código $LASTEXITCODE." }
}

if ((Invoke-BackupDocker context show) -notin @('default', 'desktop-linux')) { throw 'Use o contexto Docker local.' }
Invoke-BackupDocker image inspect $image | Out-Null
$localData = (Resolve-Path -LiteralPath $env:LOCALAPPDATA).Path
$drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($localData))
if ($drive.DriveType -ne 'Fixed' -or $localData.StartsWith($repo.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) {
  throw 'O destino precisa ser local e ficar fora do repositório.'
}
if ($drive.AvailableFreeSpace -lt 512MB) { throw 'Espaço insuficiente para o backup dirigido.' }
$folder = Join-Path $localData ('Aruka-Agenda-G9-' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$null = New-Item -ItemType Directory -Path $folder
$acl = Get-Acl -LiteralPath $folder
$acl.SetAccessRuleProtection($true, $false)
foreach ($rule in @($acl.Access)) { $acl.RemoveAccessRuleAll($rule) }
foreach ($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User, [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))) {
  $rule = [Security.AccessControl.FileSystemAccessRule]::new($sid, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
  $acl.AddAccessRule($rule)
}
Set-Acl -LiteralPath $folder -AclObject $acl
$confirmedAcl = Get-Acl -LiteralPath $folder
if (-not $confirmedAcl.AreAccessRulesProtected) { throw 'A pasta de recuperação precisa ter acesso restrito.' }

$caPath = Join-Path $folder 'supabase-prod-ca-2021.crt'
Invoke-WebRequest -UseBasicParsing -Uri 'https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt' -OutFile $caPath -TimeoutSec 20
$ca = [Security.Cryptography.X509Certificates.X509Certificate2]::new($caPath)
$fingerprintSha = [Security.Cryptography.SHA256]::Create()
try {
  $fingerprint = [BitConverter]::ToString($fingerprintSha.ComputeHash($ca.RawData)).Replace('-', '').ToLowerInvariant()
  if ($fingerprint -ne '807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa') { throw 'Certificado CA Supabase inesperado.' }
} finally {
  $fingerprintSha.Dispose()
  $ca.Dispose()
}

$secure = Read-Host "Senha do banco Supabase do projeto $project" -AsSecureString
$buffer = [IntPtr]::Zero
$passwordText = $null
$started = Get-Date -Format o
$mount = "type=bind,source=$folder,target=/backup"
$connection = @('--host', $pooler.DnsSafeHost, '--port', "$($pooler.Port)", '--username', $pooler.UserInfo,
  '--dbname', 'postgres', '--no-password', '--format=custom', '--lock-wait-timeout=10s')
$archives = @('agenda-schema.dump', 'agenda-data.dump')
try {
  $buffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  $passwordText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer)
  if ([string]::IsNullOrEmpty($passwordText) -or $passwordText -match '[\r\n]') { throw 'Senha de banco inválida.' }
  # The PostgreSQL arguments are fixed or validated above and contain no whitespace.
  $entry = 'set -f; PGPASSWORD=$(head -n 1 | tr -d ''\015''); [ ${#PGPASSWORD} -gt 0 ] || exit 1; export PGPASSWORD; exec pg_dump $@'
  $passwordText | docker run --rm -i --pull=never --mount $mount -e PGSSLMODE=verify-full -e PGSSLROOTCERT=/backup/supabase-prod-ca-2021.crt `
    -e 'PGOPTIONS=-c default_transaction_read_only=on' --entrypoint sh $image -c $entry sh @connection `
    --schema-only --schema=public --schema=private --schema=auth --schema=supabase_migrations --file=/backup/agenda-schema.dump
  if ($LASTEXITCODE -ne 0) { throw "A coleta do schema falhou. Código $LASTEXITCODE." }
  $passwordText | docker run --rm -i --pull=never --mount $mount -e PGSSLMODE=verify-full -e PGSSLROOTCERT=/backup/supabase-prod-ca-2021.crt `
    -e 'PGOPTIONS=-c default_transaction_read_only=on' --entrypoint sh $image -c $entry sh @connection `
    --data-only --strict-names '--table=public.agenda_*' --table=supabase_migrations.schema_migrations --file=/backup/agenda-data.dump
  if ($LASTEXITCODE -ne 0) { throw "A coleta dos dados falhou. Código $LASTEXITCODE." }
} finally {
  $passwordText = $null
  if ($buffer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer) }
  $secure.Dispose()
}

$readMount = "$mount,readonly"
$catalog = Invoke-BackupDocker run --rm --pull=never --network none --mount $readMount --entrypoint pg_restore $image --list /backup/agenda-data.dump
foreach ($table in @('agenda_compromissos', 'agenda_series', 'agenda_participantes', 'agenda_excecoes', 'agenda_apresentacoes')) {
  if (-not ($catalog -match "TABLE DATA public $table ")) { throw "Arquivo sem dados de $table." }
}
if (-not ($catalog -match 'TABLE DATA supabase_migrations schema_migrations ')) { throw 'O arquivo não contém o histórico.' }
$files = foreach ($archive in $archives) {
  Invoke-BackupDocker run --rm --pull=never --network none --mount $readMount --entrypoint pg_restore $image --file=/dev/null "/backup/$archive"
  $path = Join-Path $folder $archive
  [ordered]@{ file = $archive; bytes = (Get-Item -LiteralPath $path).Length; sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLowerInvariant() }
}
$evidence = [ordered]@{
  project = $project; started = $started; finished = (Get-Date -Format o)
  method = 'pg_dump custom e leitura integral com pg_restore sem banco de destino'
  scope = 'Schema public/private/auth/supabase_migrations e dados das tabelas da Agenda e do histórico de migrations'
  backup_created = $true; backup_integrity_verified = $true; restore_rehearsed = $false; files = @($files)
}
($evidence | ConvertTo-Json -Depth 5) | Set-Content -LiteralPath (Join-Path $folder 'manifest.json') -Encoding UTF8
Write-Output "Pasta restrita: $folder"
$evidence | ConvertTo-Json -Depth 5
