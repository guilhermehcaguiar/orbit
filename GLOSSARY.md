# Orbit

Vocabulário da organização acadêmica e do tempo de estudo.

## Language

**Workspace**:
Espaço pessoal de organização acadêmica que reúne disciplinas, compromissos, preferências e histórico de estudo.

**Subject (Disciplina)**:
Matéria estudada à qual podem ser associados **Entries**. Remover uma disciplina mantém seus compromissos, sem a associação.

**Class (Aula)**:
Horário semanal recorrente de uma **Subject**: dia da semana, início, fim e sala. Aulas que se sobrepõem no mesmo dia geram um aviso de conflito; remover a disciplina remove suas aulas.

**Entry (Compromisso)**:
Registro acadêmico de um **Workspace**, classificado como tarefa, prova ou evento; pode estar associado a uma **Subject**.

**Task (Tarefa)**:
**Entry** que pode ser concluído e reaberto, com prazo opcional.

**Exam (Prova)**:
**Entry** que representa uma avaliação em uma data obrigatória, com horário, peso na média da **Subject**, nota máxima, nota obtida e tópicos cobrados opcionais. A média da disciplina usa a escala de 0 a 10 e pondera pelos pesos quando existem.

**Event (Evento)**:
**Entry** com data obrigatória que representa um compromisso no calendário.

**Pomodoro**:
Ciclo de foco ou pausa com duração definida, que pode ser pausado, retomado ou cancelado. Depois de um número configurado de sessões de foco, a pausa seguinte é longa e reinicia o ciclo.

**StudySession (Sessão de estudo)**:
Registro de um período de foco concluído do **Pomodoro**, opcionalmente vinculado a uma **Subject** e a uma **Task** ou **Exam**. Pausas e períodos cancelados não são sessões de estudo.

**Weekly goal (Meta semanal)**:
Minutos de foco que o estudante pretende somar de segunda a domingo; o progresso conta **StudySessions** desde a segunda-feira do **Local day**.

**Readiness (Preparo)**:
Avaliação de uma **Exam** nos próximos 30 dias pelo foco na sua **Subject** nas últimas duas semanas e pelas **Tasks** pendentes dela: bem encaminhado, precisa de atenção ou pouco preparo.

**Insight**:
Observação gerada das estatísticas do estudante, como uma prova próxima com pouco preparo, tarefas atrasadas, variação de foco, sequência de dias ou melhor horário de estudo.

**Local day (Dia local)**:
Data do estudante no seu fuso horário atual, usada para determinar hoje, prazos e agrupamentos diários.
