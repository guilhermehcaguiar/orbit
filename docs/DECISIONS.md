# ADRs iniciais

## ADR-001 — Modular monolith
**Decisão:** usar modular monolith em vez de microservices.
**Motivo:** menor custo operacional, transações simples e evolução rápida, mantendo fronteiras para extração futura.

## ADR-002 — API dedicada
**Decisão:** Next.js não será o único backend. Regras centrais ficam em NestJS.
**Motivo:** separação clara, futuros clientes mobile, jobs e IA sem acoplar domínio ao framework web.

## ADR-003 — Supabase (substituído)
**Decisão:** usar Supabase para Postgres, Auth e Storage.
**Motivo:** acelera MVP mantendo PostgreSQL padrão e recursos fortes de autorização/RLS.
**Substituído por:** ADR-006 — PostgreSQL convencional e hospedagem da demonstração.

## ADR-004 — IA como adapter
**Decisão:** provider de IA atrás de interface.
**Motivo:** evitar lock-in, facilitar testes e permitir modelos diferentes por recurso.

## ADR-005 — Hybrid planner
**Decisão:** regras duras em código; IA ajuda em priorização e explicação.
**Motivo:** confiabilidade e previsibilidade.

## ADR-006 — PostgreSQL convencional e hospedagem da demonstração

**Decisão** — Hospedar o frontend na Vercel Hobby, a API NestJS em um Web Service Node nativo no Render Free e o banco no Neon PostgreSQL Free. Preservar o monólito modular, o driver `pg` e o Drizzle. Usar uma URL do pooler com papel restrito no runtime e uma URL direta com papel de migração na operação autorizada de banco.

**Motivo** — Aproveitar o workspace e o SQL padrão que o Orbit já utiliza. Os provedores dão suporte à demonstração inicial dentro das cotas. A disponibilidade, o cold start e os limites de recuperação devem ser verificados antes de aceitar dados reais. Consulte o [runbook](DEPLOYMENT.md).

Identidade e storage ficam pendentes nos ciclos correspondentes.

## ADR-007 — Clerk Hobby e primeiro fluxo por conta

**Decisão** — Usar Clerk Hobby para identidade, mantendo dados acadêmicos no
PostgreSQL. A web encaminha requisições autenticadas ao NestJS, que valida JWTs
e resolve o usuário interno por emissor/identificador externo. Disciplinas são
a primeira entidade conectada; o workspace local permanece independente.

**Motivo** — Evitar armazenar senhas no Orbit e aproveitar os fluxos de sessão
do provedor. O usuário exige operação gratuita: não ativar Billing, cobrança
ou recursos pagos. Conferir as cotas do plano antes da publicação.

**Consequências** — Login real exige uma aplicação Clerk configurada. Trocar
o provedor pode exigir migrar usuários e sessões; os dados acadêmicos ficam
no banco do projeto. RLS, filtros de proprietário e identidade limitada à
transação protegem disciplinas. Consulte [AUTHENTICATION.md](AUTHENTICATION.md).

## ADR-008 — Workspace sincronizado como documento por conta

**Decisão** — Salvar o Workspace de cada conta como um documento JSONB na
tabela `workspaces`, com revisão para controle de concorrência otimista. O
navegador continua sendo a cópia de trabalho; `sync.ts` envia as alterações e,
num conflito (HTTP 409), une os documentos por registro antes de gravar de novo.

**Motivo** — Funcionar em qualquer aparelho sem reescrever o Workspace, que já
normaliza cada registro ao ler e funciona sem conexão. Uma tabela por entidade
exigiria endpoints, RLS e testes para cada tipo e tiraria o modo offline.

**Consequências** — Regras de cada registro ficam na web (`workspace.ts`), e a
API valida a forma e o tamanho do documento (512 KB). Uma exclusão feita sem
conexão pode reaparecer se outro aparelho ainda tiver o registro. Relatórios no
servidor exigiriam ler os documentos; se surgirem, extrair tabelas a partir dele.

