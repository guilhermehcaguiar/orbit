# Conta e Workspace sincronizado

Autenticação confirma quem está usando o Orbit; autorização limita os registros
à identidade verificada. O Clerk cuida de cadastro, login, recuperação de acesso
e sessão. O Orbit não recebe nem armazena senhas.

## Acesso por conta

- Com o Clerk configurado, o `proxy.ts` exige sessão em todo o workspace
  (`/app` e as seções da navegação) e em `/account`. Visitantes sem sessão vão
  para `/login` e voltam à página pedida depois de entrar.
- O Workspace inteiro (disciplinas, tarefas, provas, eventos, sessões de foco e
  preferências) é salvo na conta como um documento (`/api/account/workspace`) e
  também no navegador, em uma chave por conta (`orbit.workspace.v1:<userId>`).
  O navegador é a cópia de trabalho: o app abre na hora e funciona sem conexão.
- `features/workspace/sync.ts` envia cada alteração após uma pausa curta e traz
  o que outro aparelho gravou ao voltar à aba. Edições concorrentes são unidas
  por registro; no mesmo registro vale a versão do aparelho que grava. O rodapé
  mostra o estado (sincronizado, sincronizando ou sem conexão).
- No primeiro login, os dados que já estavam no navegador e as disciplinas da
  antiga área `/account/subjects` entram no documento da conta. A página de
  Disciplinas do workspace é a única; a área separada foi removida.
- Sem as chaves do Clerk, o workspace abre sem conta apenas em desenvolvimento
  e testes. Na produção da Vercel (`VERCEL_ENV=production`), a ausência das
  chaves interrompe a renderização.

## Operação gratuita

Usar somente **Clerk Hobby**, sem cartão, Billing, SMS ou recursos pagos. A
[página de preços](https://clerk.com/pricing) atualmente informa limite de 50 mil
usuários retidos mensais por aplicação; conferir as cotas antes de publicar.
Os demais provedores também estão sujeitos a cotas. O código não provisiona
serviços nem ativa cobrança.

## Configuração

1. Criar uma aplicação de desenvolvimento no Clerk Hobby e configurar os
   métodos gratuitos de login desejados.
2. Em `apps/web/.env.local`, definir `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`,
   `CLERK_SECRET_KEY`, `API_URL=http://localhost:3001/api/v1` e
   `FRONTEND_URL=http://localhost:3000` (origem autorizada da aplicação).
   Nunca colocar a chave secreta em variáveis `NEXT_PUBLIC_*`, Git ou chat.
3. No `.env` da raiz ou da API, definir `AUTH_ISSUER` como a origem HTTPS exata
   da instância Clerk, sem barra final, e `FRONTEND_URL=http://localhost:3000`.
   A origem deve coincidir com a usada no navegador: `localhost` e `127.0.0.1`
   são diferentes.
4. Configurar PostgreSQL isolado e aplicar as migrations com papel de migração,
   conforme [DATABASE.md](DATABASE.md). Configurar `DATABASE_URL` da API com o
   papel restrito de runtime descrito abaixo.
5. Reiniciar o desenvolvimento. Em produção, configurar as chaves antes do
   build. Abrir `/login`, cadastrar uma conta e acessar `/app`.

Sem as duas chaves web, o modo local permanece disponível e a conta não expõe
disciplinas. Fornecer apenas uma chave é erro de configuração. Sem emissor,
a API rejeita as sessões; sem banco, a persistência fica indisponível. Não
existe usuário fictício ou fallback compartilhado.

## Banco e isolamento

As migrations `0001_eminent_lilith.sql` e `0002_ambitious_valkyrie.sql` criam
`user_identities` e `subjects` e habilitam/forçam RLS. O UUID interno é resolvido
por emissor e identificador externo, sem confiar em e-mail nem em `user_id`
enviado pelo cliente. A tabela `profiles` anterior permanece separada e não
tem endpoint público nesta entrega.

O operador concede ao runtime somente `USAGE` no schema e `SELECT, INSERT,
UPDATE, DELETE` em `user_identities` e `subjects` e `SELECT, INSERT, UPDATE`
em `workspaces`. O papel deve ser `NOSUPERUSER NOBYPASSRLS`,
sem DDL, alteração de papéis ou `TRUNCATE`. A aplicação recusa superuser/bypass
em operações autenticadas. Nenhuma migration foi aplicada a banco externo.

Cada operação inicia uma transação, define emissor/identificador com
`set_config(..., true)`, resolve o UUID e define o proprietário na mesma
transação. Commit/rollback limpam a identidade antes de liberar a conexão.
Consultas usam parâmetros, filtro de proprietário e políticas RLS.

## Login

Configurado na instância de desenvolvimento do Clerk pela CLI (`clerk config
patch`): entrada por senha (mínimo de 8 caracteres, opcional no cadastro) ou por
código enviado ao e-mail, Google e GitHub, e sessão de até 30 dias sem expirar
por inatividade.

## Requisições

1. Clerk autentica a pessoa e mantém a sessão na web.
2. A sincronização usa `/api/account/workspace` na mesma origem. Mutações verificam a
   origem contra CSRF; tokens não são salvos no armazenamento local.
3. O gateway da conta (`features/account/gateway.ts`) obtém o token, limita o
   corpo pelo contrato `@orbit/contracts`, encaminha ao NestJS com Bearer e
   devolve `{ message }` exibível, repassando as mensagens de validação da API.
4. A API verifica assinatura RS256 via JWKS do emissor configurado, validade,
   emissor, identificador, sessão e origem. Sessões pendentes são rejeitadas.
5. A operação acessa somente o Workspace da identidade verificada.

Respostas da conta usam `Cache-Control: no-store`. Logs operacionais excluem
tokens, cabeçalhos arbitrários, query strings, corpos e dados do Workspace.
O limitador considera o IP da conexão, sem confiar em headers encaminhados ou
isentar localhost. Validar o comportamento no proxy real antes da publicação.

## Verificação e pendências

`npm run check` executa lint, tipos, builds, testes de regras, testes HTTP com
JWTs assinados e PostgreSQL/PGlite e fluxos Playwright em desktop/mobile.

Os testes não usam uma aplicação real Clerk: verificam JWTs, RLS, isolamento e
acesso anônimo. Cadastro, recuperação, login e logout reais ainda precisam de
smoke com o provedor configurado, seguido de teste em dois dispositivos e no
banco hospedado.
