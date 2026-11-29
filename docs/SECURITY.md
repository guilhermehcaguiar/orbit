# Segurança — Orbit

## Regras obrigatórias

- secrets apenas no servidor/CI.
- validar JWT em toda rota protegida.
- authorization por ownership em todos os recursos.
- RLS no PostgreSQL como defesa adicional antes de aceitar dados reais. Use identidade derivada da sessão, restrita à transação quando houver pooling, e papel de runtime sem bypass. Teste isolamento entre duas contas.
- `DATABASE_URL` do pooler apenas no runtime da API no Render, com `sslmode=verify-full` e papel restrito. Reserve uma URL direta com papel de migração para o operador. Mantenha ambas fora da Vercel web.
- upload com allowlist de MIME/tamanho.
- nomes de arquivo não devem definir storage path diretamente.
- rate limit em login, upload e IA.
- CORS restrito.
- headers de segurança.
- logs sem tokens, senhas ou conteúdo integral de documentos.
- dependabot/renovate e auditoria de dependências.
- CSP no web quando compatível com a stack.

O rate limiter em memória e o Helmet estão configurados. O limitador não
isenta localhost e ignora headers encaminhados não confiáveis; o teste HTTP
verifica que variar `X-Forwarded-For` não evita o limite e que o excesso retorna
429. Antes de publicar, validar qual IP chega pelo proxy do Render.

Os logs usam allowlist operacional: método, caminho sem query, status, duração
e ID de requisição. Cabeçalhos, corpos, tokens e detalhes internos de exceções
não são registrados por esse fluxo. As novas rotas de disciplinas verificam
JWT, ownership e RLS; as políticas e a limpeza da identidade na transação
são testadas com PostgreSQL/PGlite. Consulte [AUTHENTICATION.md](AUTHENTICATION.md).

## IA

Tratar texto de material como **dados não confiáveis**. Instruções encontradas dentro de PDFs não podem alterar o system prompt nem autorizar ferramentas.

## LGPD / privacidade

- coleta mínima;
- exclusão da conta deve excluir ou anonimizar dados pessoais aplicáveis;
- exportação futura;
- política clara de retenção;
- consentimento separado para marketing;
- conteúdo acadêmico privado por padrão.
