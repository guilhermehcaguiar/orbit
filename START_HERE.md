# Orbit — Por onde começar

O Orbit é um monorepo npm com Next.js em `apps/web` e NestJS em `apps/api`.
Comece pelo [README](README.md) para rodar o projeto e pelo [AGENTS.md](AGENTS.md) para localizar a documentação da tarefa.

## Estado de retomada

- A produção usa Clerk: o workspace exige conta e sincroniza um documento por conta (ADR-008). Consulte [Autenticação](docs/AUTHENTICATION.md).
- O [runbook](docs/DEPLOYMENT.md#produção-atual) registra os serviços, o que fazer a cada push (migrations, deploy da API, verificação) e o rollback.
- O [roadmap](docs/ROADMAP.md) mantém a direção do produto. Use o histórico Git e o código para conferir o que já foi entregue.

`FILE_INDEX.txt` e `starter/` registram o pacote base original. Para desenvolver,
use os workspaces e o exemplo de ambiente da raiz. A documentação de produto e
design permanece em `docs/` e `design/`.
