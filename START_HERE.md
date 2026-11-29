# Orbit — Por onde começar

O Orbit é um monorepo npm com Next.js em `apps/web` e NestJS em `apps/api`.
Comece pelo [README](README.md) para rodar o projeto e pelo [AGENTS.md](AGENTS.md) para localizar a documentação da tarefa.

## Estado de retomada

- Na `main`, o Workspace funciona no navegador. A área de disciplinas por conta usa Clerk e PostgreSQL quando o ambiente está configurado. Consulte [Autenticação](docs/AUTHENTICATION.md).
- Para retomar a publicação com Clerk, valide cadastro, login e gravação de disciplinas em um ambiente isolado. O [runbook](docs/DEPLOYMENT.md#produção-atual) registra a revisão ativa e a [verificação da candidata](docs/DEPLOYMENT.md#verificação-da-publicação-com-clerk).
- O [roadmap](docs/ROADMAP.md) mantém a direção do produto. Use o histórico Git e o código para conferir o que já foi entregue.

`FILE_INDEX.txt` e `starter/` registram o pacote base original. Para desenvolver,
use os workspaces e o exemplo de ambiente da raiz. A documentação de produto e
design permanece em `docs/` e `design/`.
