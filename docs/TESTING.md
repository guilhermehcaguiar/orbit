# Estratégia de Testes

## Verificações disponíveis

- `npm run lint`, `npm run typecheck`, `npm run test` e `npm run build`.
- A API usa `node:test`, injeção HTTP do Fastify e dublês de persistência.
  Cobre porta e precedência de configuração, health, CORS, validação,
  tratamento de erros, ID de requisição, repositório e lifecycle do pool.
- `npm run db:check --workspace @orbit/api` verifica o histórico local de migrations.
- O [runbook](DEPLOYMENT.md) descreve o smoke HTTP local e os smokes externos
  pendentes.
- A web usa `node:test` e a execução nativa de TypeScript do Node 24, sem
  dependências adicionais: `npm run test --workspace @orbit/web`.
  Os testes exercitam as operações do workspace com armazenamento em memória
  e relógio controlado: vínculos de disciplinas, edição e conclusão de tarefas,
  validação e recuperação de dados persistidos, falhas de armazenamento,
  ciclo completo do Pomodoro e atualização do dia local.
- Os testes temporais avançam o relógio sem aguardar minutos reais. Cobrem
  sessão vencida ao reabrir, pausa/retomada, conclusão sem duplicação sequencial,
  retorno de aba suspensa, viradas de mês/ano e liberação de agendamentos.
  Não substituem testes de navegador para hidratação e eventos reais.

## Navegador e CI implementados

```bash
npm exec --workspace @orbit/web -- playwright install chromium
npm run test:e2e
npm run check
```

Playwright executa em Chromium desktop/mobile, com um contexto limpo por teste,
servidor de produção na porta 3100 e relógio controlado. Cobre registros e
persistência, conclusão/edição, desvinculação, calendário, Pomodoro, virada do
dia, alterações entre abas e acesso anônimo à conta. Não espera minutos reais.

Os testes HTTP usam JWTs RS256 assinados e PostgreSQL/PGlite isolado. Aplicam
as migrations reais, usam papel sem superuser/bypass e validam ownership,
RLS independente dos filtros, identidade limpa na conexão reutilizada,
validação de entrada, sessões inválidas e rate limiting. O JWKS é local ao
teste; não há credenciais nem rede/banco externos.

`.github/workflows/ci.yml` instala com `npm ci`, prepara Chromium e executa
`npm run check`. O Turborepo compartilha o build entre os testes. Relatórios,
screenshots e traces ficam em `apps/web/playwright-report` e
`apps/web/test-results`, ignorados pelo Git e preservados como artefatos no CI.
O workflow precisa ser enviado ao GitHub para executar no runner remoto.

Executar a suíte local sem chaves reais Clerk. Login real e persistência
hospedada exigem a configuração de [AUTHENTICATION.md](AUTHENTICATION.md).

## Cobertura futura

### Unitários
- scoring de prioridade;
- cálculo de disponibilidade;
- regras de conflito;
- casos de uso de domínio;
- validadores.

### Integração
- repositories + Postgres;
- autenticação/authorization;
- geração/aceite de study plan com provider fake;
- storage adapters.

### E2E
Playwright cobrindo fluxos críticos:
1. cadastro/login;
2. onboarding;
3. criar disciplina;
4. criar prova e tarefa;
5. iniciar/finalizar Pomodoro;
6. visualizar dashboard atualizado;
7. gerar e aceitar plano inteligente.

## Gates de CI planejados

- format check;
- lint;
- typecheck;
- unit/integration;
- build web;
- build api;
- E2E em PRs principais.

## Meta inicial

Cobertura deve proteger regras críticas, não perseguir 100% artificial. Exigir cobertura elevada no domínio e menor em componentes puramente visuais.
