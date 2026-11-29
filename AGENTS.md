<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Orbit — retomada

1. Confira `git status -sb` e os últimos commits. Leia [START_HERE.md](START_HERE.md) para identificar o estado do projeto e o ponto de entrada da tarefa.
2. Selecione a documentação pelo assunto:
   - **Arquitetura e domínio** — [GLOSSARY.md](GLOSSARY.md), [ARCHITECTURE.md](docs/ARCHITECTURE.md) e [DECISIONS.md](docs/DECISIONS.md) para termos, responsabilidades e decisões.
   - **Workspace local** — [WORKSPACE_ARCHITECTURE.md](docs/WORKSPACE_ARCHITECTURE.md) ao mudar persistência no navegador, Dia local ou Pomodoro.
   - **Conta, disciplinas e isolamento** — [AUTHENTICATION.md](docs/AUTHENTICATION.md) e [DATABASE.md](docs/DATABASE.md) ao mudar Clerk, sessões, migrations ou RLS.
   - **Deploy** — leia o [runbook](docs/DEPLOYMENT.md) antes de mexer na Vercel, no Render ou no Neon. Confirme o commit ativo e o banco de destino. A revisão publicada pode divergir da `main`.
   - **Testes** — consulte [TESTING.md](docs/TESTING.md) para escolher a verificação conforme os fluxos afetados.
