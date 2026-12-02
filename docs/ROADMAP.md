# Roadmap de Implementação

## Fase 0 — Fundação

- Implementado: monorepo, configurações compartilhadas, design system, landing, telas visuais de acesso, shell, dashboard demonstrativo, healthcheck e persistência de perfis.
- Preparação de hospedagem: compatibilidade com `PORT` do Render, pool da API e [runbook](DEPLOYMENT.md) para Vercel Hobby, Render Free e Neon PostgreSQL Free.
- Pendente: provisionar ambiente de demonstração, aplicar a migration autorizada em banco isolado e executar os smokes externos.
- Implementado no código: CI com lint, tipos, builds, testes e Playwright desktop/mobile; falta executar no GitHub.
- Implementado no código: Clerk opcional, área de disciplinas por conta, JWT, ownership/RLS testados, logs limitados e rate limiting sem isenção de localhost.
- Antes de dados reais: configurar Clerk/banco, aplicar migrations em ambiente isolado, validar login/logout reais e isolamento hospedado, revisar limites atrás do proxy e definir recuperação do banco.

## MVP local

O workspace em `/app` permite organizar disciplinas, tarefas, provas e eventos,
acompanhar uma agenda mensal, usar o Pomodoro e consultar estatísticas e um
plano por prazos. Preferências e registros são salvos no navegador. Valide o
fluxo com o MVP local antes de integrar identidade, banco e hospedagem.

## Workspace por conta (entregue)

O workspace exige conta (Clerk) e sincroniza disciplinas, aulas, tarefas, provas,
sessões de foco e preferências como um documento por conta (ADR-008). Também
entraram provas com peso e notas, aulas semanais com visão de semana, Pomodoro
ligado a tarefas e provas com pausa longa, estatísticas com insights e o plano
de estudos por regras. Próximos: IA explicando e ajustando o plano (Fase 3),
PWA e notificações (Fase 5). Consulte [Autenticação](AUTHENTICATION.md).

## Fase 1 — Evolução do core acadêmico
- onboarding;
- semestres;
- disciplinas;
- horários;
- tarefas;
- provas;
- calendário;
- dashboard real.

## Fase 2 — Foco
- Pomodoro;
- histórico;
- estatísticas básicas;
- preferências.

## Fase 3 — IA
- planner híbrido;
- geração de plano;
- aceite/edição;
- tracking de ai_runs;
- fallback determinístico.

## Fase 4 — Materiais/RAG
- upload;
- processamento;
- busca vetorial (pgvector);
- resumo;
- tutor contextual.

## Fase 5 — Produto
- PWA;
- notificações;
- calendários externos;
- refinamento de analytics;
- experimentos de retenção.
