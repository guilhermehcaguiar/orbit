# Workspace local

O formato persistido continua sendo `orbit.workspace.v1`; registros válidos
existentes não precisam de migração.

- `workspace.ts` concentra as operações acadêmicas e a persistência. As telas
  enviam intenções de criar, editar, remover ou concluir; não reescrevem o estado
  inteiro. A leitura valida registros individualmente, remove vínculos inválidos
  e recupera os itens válidos de um documento parcialmente inválido.
- `pomodoro.ts` concentra início, pausa, retomada, cancelamento, tempo restante
  e conclusão. `pomodoro.read()` é a única leitura: estado, modo, restante,
  progresso e contagem já com o relógio injetado; `onTick` avisa a cada segundo
  só enquanto a sessão corre. A tela usa `useFocus()` e só renderiza. O histórico mantém o prazo original da sessão, mesmo quando o
  navegador desperta depois dele. Uma sessão de foco concluída é contabilizada
  uma vez nas operações sequenciais; pausa não cria histórico de estudo.
- `local-day.ts` notifica a virada da meia-noite local e recalcula o próximo
  agendamento ao retornar ao navegador, incluindo mudanças no relógio local.
- `agenda.ts` responde às perguntas das telas sobre as Entries em um Dia local: lembretes, listas filtradas, atraso, calendário do mês, progresso por disciplina, busca, painel, plano e estatísticas. Os componentes só renderizam.
- `planner.ts` monta os próximos 7 dias por regras (ADR-005): demandas de provas dos próximos 21 dias (peso e foco recente), tarefas com prazo em 14 dias ou atrasadas, tarefas sem prazo e revisão de disciplinas com aulas e sem foco há uma semana; blocos do tamanho do Pomodoro até a meta semanal dividida por sete, no máximo dois por demanda ao dia, em horários livres de 8h a 22h fora das aulas e dos compromissos com horário, começando pelo melhor período do estudante. Cada bloco traz o motivo e abre o Pomodoro já vinculado. A IA, quando entrar, só explica e ajusta esse plano.
- `statistics.ts` mede o estudante em um período (7 dias, 30 dias ou 12 semanas) contra o período anterior: foco por dia ou semana, sequência de dias, meta semanal (de segunda ao Dia local), ritmo por dia da semana e parte do dia, entregas no prazo, preparo para provas e foco por disciplina, mais até cinco insights. `statistics-view.tsx` só desenha: colunas, barras, mapa de calor e tabelas, com dica no foco e na passagem do ponteiro e tabela equivalente.
- `classes` guarda as aulas semanais (`checkClass`, `classConflicts`). `agenda.ts` lê a semana (`readWeek`: aulas e provas ou eventos com horário na grade, o resto como compromissos do dia) e a próxima aula (`readNextClass`); `week-grid.tsx` desenha a semana de 7h a 23h.
- Provas e eventos guardam `time`; provas guardam `weight`, `grade`, `maxGrade` e `topics`, validados em `checkEntry`. As estatísticas calculam a média por disciplina e a relação entre o foco das duas semanas anteriores e a nota.
- Cada tarefa guarda `completedAt` e `createdAt`; cada sessão de foco guarda a `subjectId` escolhida no Pomodoro. Registros antigos são lidos com esses campos vazios.
- `store.ts` adapta armazenamento, eventos e relógio do navegador aos módulos,
  expondo hooks com snapshots estáveis e valores iniciais para hidratação.
  Um único listener de armazenamento atende os assinantes do workspace.
  A primeira assinatura do Workspace inicia o acompanhamento do Pomodoro e
  a última o encerra. A tela atualiza o contador a partir do snapshot.

Os testes atravessam as operações utilizadas pelas telas, com relógio e
armazenamento controlados. As dependências temporais são internas: nenhuma
interface de sincronização remota foi introduzida.

O armazenamento local continua sujeito a escritas concorrentes entre abas;
esta alteração não introduz transações ou sincronização entre dispositivos.
Se uma escrita falhar, as alterações permanecem na memória e o aviso existente
continua visível; uma escrita posterior bem-sucedida salva o estado acumulado.
