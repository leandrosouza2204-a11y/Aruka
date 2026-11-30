# Workflow de QA Autenticado - LOCAL_QA

## Fluxo principal

1. Iniciar Docker.
2. Executar:

```bash
npx supabase status
```

3. Preparar usuario e dados locais:

```bash
npm run qa:local:setup
```

4. Validar login e Dashboard:

```bash
npm run qa:dashboard-authenticated
```

5. Consultar evidencias em:

```text
reports/product-audit/dashboard-v1/evidence/
```

6. Implementar melhorias em ciclo proprio.

## Credenciais locais

As credenciais completas ficam somente em arquivos ignorados:

- `.env.qa.local`
- `.qa-local-credentials.txt`

## Protecao

`LOCAL_QA` aceita somente `localhost` ou `127.0.0.1`. Supabase Cloud, producao, dominios publicos e project ref remoto sao bloqueados pelo guard antes de login ou navegacao.

## Recriar apenas dados QA

```bash
npm run qa:local:user
npm run qa:local:data
```

Nao criar staging remoto e nao usar producao para auditorias desta fase.

## Dashboard: frontend local e Chrome CDP

O backend local existente deve estar ativo antes de iniciar o frontend. Confira os contêineres locais e o endpoint `http://127.0.0.1:54321`; não use `.env.local` sozinho para este QA. O usuário canônico é `qa.local@aruka.test`; sua senha fica em `.env.qa.local` e `.qa-local-credentials.txt`, que são ignorados pelo Git.

```powershell
node --env-file=.env.qa.local scripts/start-dashboard-local-qa.mjs
```

O script exige o Supabase em `localhost:54321` ou `127.0.0.1:54321`, injeta a chave pública padrão do ambiente local sem exibi-la e inicia o Vite em `127.0.0.1:5173`. O arquivo `.env.qa.local` precisa conter `VITE_SUPABASE_URL` local. Para o navegador, use um perfil dedicado fora do repositório:

```powershell
$qaProfile = Join-Path $env:TEMP 'aruka-dashboard-qa-profile'
Start-Process -FilePath 'C:\Program Files\Google\Chrome\Application\chrome.exe' -ArgumentList @('--remote-debugging-port=9222', '--remote-debugging-address=127.0.0.1', "--user-data-dir=$qaProfile", 'http://localhost:5173/') -WindowStyle Hidden
node --env-file=.env.qa.local scripts/validate-authenticated-runtime-precheck.mjs
```

O endpoint CDP é `http://127.0.0.1:9222`. O precheck valida a sessão no navegador; não equivale a uma auditoria de RLS remota. Caso o login falhe, confirme primeiro o destino local e teste as credenciais existentes. O procedimento histórico `C:\Backups\Aruka\reset-local-qa-user-password.ps1` pede seleção explícita do usuário e senha segura; inspecione-o antes de usá-lo e não aplique-o a serviços remotos. Para encerrar, pare somente os processos de frontend e Chrome dedicados iniciados para o QA; preserve contêineres e volumes existentes.
