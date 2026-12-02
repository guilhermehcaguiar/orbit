import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error; });
});

async function subject(page: Page) {
  await page.goto('/subjects');
  await page.getByRole('button', { name: 'Nova disciplina', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome da disciplina').fill('Cálculo I');
  await dialog.getByLabel('Professor(a)', { exact: true }).fill('Ana');
  await dialog.getByRole('button', { name: 'Adicionar disciplina', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cálculo I', exact: true })).toBeVisible();
}

test('disciplina e tarefa persistem; conclusão sobrevive à edição e remoção desvincula a tarefa', async ({ page }) => {
  await subject(page);
  await page.goto('/tasks');
  await page.getByRole('region', { name: 'Suas tarefas', exact: true }).getByRole('button', { name: 'Nova tarefa', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Título', { exact: true }).fill('Lista de limites');
  await dialog.getByLabel('Prazo', { exact: true }).fill('2026-12-10');
  await dialog.getByRole('combobox', { name: 'Disciplina', exact: true }).selectOption({ label: 'Cálculo I' });
  await dialog.getByRole('button', { name: 'Adicionar tarefa', exact: true }).click();
  await page.reload();
  await expect(page.getByText('Lista de limites', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Concluir Lista de limites', exact: true }).click();
  await page.getByRole('button', { name: 'Editar Lista de limites', exact: true }).click();
  await dialog.getByLabel('Título', { exact: true }).fill('Lista revisada');
  await dialog.getByRole('button', { name: 'Salvar alterações', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reabrir Lista revisada', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/subjects');
  await page.getByRole('button', { name: 'Remover Cálculo I', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirmar remoção', exact: true }).click();
  await page.goto('/tasks');
  await expect(page.getByText('Lista revisada', { exact: true })).toBeVisible();
  await expect(page.getByText('Sem disciplina', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reabrir Lista revisada', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Concluir Lista revisada', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Remover Lista revisada', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirmar remoção', exact: true }).click();
  await page.reload();
  await expect(page.getByText('Nenhuma tarefa nesta lista', { exact: true })).toBeVisible();
});

test('provas e eventos aparecem no calendário, inclusive após trocar o mês', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T12:00:00-03:00') });
  await page.goto('/exams');
  await page.getByRole('region', { name: 'Suas provas', exact: true }).getByRole('button', { name: 'Nova prova', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Título', { exact: true }).fill('Prova de cálculo');
  await dialog.getByLabel('Data da prova', { exact: true }).fill('2026-12-10');
  await dialog.getByRole('button', { name: 'Adicionar prova', exact: true }).click();
  await page.goto('/calendar');
  await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
  await expect(page.getByText('Prova de cálculo', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Novo evento', exact: true }).click();
  await dialog.getByLabel('Título', { exact: true }).fill('Grupo de revisão');
  await dialog.getByLabel('Data do evento', { exact: true }).fill('2026-12-10');
  await dialog.getByRole('button', { name: 'Adicionar evento', exact: true }).click();
  await expect(page.getByText('Grupo de revisão', { exact: true })).toBeVisible();
  await expect(page.getByText('Prova de cálculo', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
  await expect(page.getByText('Grupo de revisão', { exact: true })).toBeVisible();
});

test('Pomodoro pausa, retoma e conclui uma vez; pausa e cancelamento não contam como estudo', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T12:00:00-03:00') });
  await page.goto('/settings');
  await page.getByLabel('Foco (minutos)', { exact: true }).fill('1');
  await page.getByLabel('Pausa (minutos)', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Salvar preferências', exact: true }).click();
  await page.goto('/pomodoro');
  await page.clock.pauseAt(new Date('2026-11-27T12:00:10-03:00'));
  await page.getByRole('button', { name: 'Iniciar foco', exact: true }).click();
  await page.clock.fastForward('00:20');
  await page.getByRole('button', { name: 'Pausar', exact: true }).click();
  await expect(page.getByRole('timer')).toHaveText('00:40');
  await page.clock.fastForward('02:00');
  await expect(page.getByRole('timer')).toHaveText('00:40');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Retomar', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Retomar', exact: true }).click();
  await page.clock.fastForward('00:40');
  await expect(page.getByText('1 sessões de foco concluídas', { exact: true })).toBeAttached();
  await page.getByRole('button', { name: 'Iniciar pausa', exact: true }).click();
  await page.clock.fastForward('01:00');
  await expect(page.getByRole('button', { name: 'Iniciar foco', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Iniciar foco', exact: true }).click();
  await page.getByRole('button', { name: 'Cancelar sessão', exact: true }).click();
  await page.clock.fastForward('02:00');
  await page.goto('/statistics');
  await expect(page.locator('.stat-tile', { hasText: 'Sessões concluídas' }).locator('.stat-value')).toHaveText('1');
});

test('foco vinculado a uma disciplina alimenta métricas, distribuição, ritmo e insights das estatísticas', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T19:00:00-03:00') });
  await subject(page);
  await page.goto('/settings');
  await page.getByLabel('Foco (minutos)', { exact: true }).fill('1');
  await page.getByLabel('Minutos por semana', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Salvar preferências', exact: true }).click();
  await page.goto('/pomodoro');
  await page.getByRole('combobox', { name: 'Disciplina estudada', exact: true }).selectOption({ label: 'Cálculo I' });
  await page.getByRole('button', { name: 'Iniciar foco', exact: true }).click();
  await expect(page.locator('.focus-dial-inner p')).toHaveText('Cálculo I');
  await page.clock.fastForward('01:00');
  await expect(page.getByText('1 sessões de foco concluídas', { exact: true })).toBeAttached();
  await expect(page.locator('.focus-session-list')).toContainText('Cálculo I');
  await page.goto('/statistics');
  await expect(page.locator('.stat-tile', { hasText: 'Tempo de foco' }).locator('.stat-value')).toHaveText('1 min');
  await expect(page.locator('.bar-list li', { hasText: 'Cálculo I' })).toContainText('100%');
  await expect(page.getByText('50% da meta semanal', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Sex, noite: 1 min' })).toBeAttached();
  await page.getByRole('button', { name: '7 dias', exact: true }).click();
  await page.getByText('Ver dados em tabela', { exact: true }).click();
  await expect(page.getByRole('row', { name: /sexta-feira, 27 de novembro 1 1/ })).toBeVisible();
});

test('prazos e calendário atualizam ao virar o dia sem recarregar', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T23:59:40-03:00') });
  await page.goto('/tasks');
  await page.clock.pauseAt(new Date('2026-11-30T23:59:45-03:00'));
  await page.getByRole('region', { name: 'Suas tarefas', exact: true }).getByRole('button', { name: 'Nova tarefa', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Título', { exact: true }).fill('Entrega de novembro');
  await dialog.getByLabel('Prazo', { exact: true }).fill('2026-11-30');
  await dialog.getByRole('button', { name: 'Adicionar tarefa', exact: true }).click();
  await expect(page.getByText('Em atraso', { exact: true })).toHaveCount(0);
  await page.clock.fastForward('00:25');
  await expect(page.getByText('Em atraso', { exact: true })).toBeVisible();
  await page.goto('/calendar');
  await expect(page.getByRole('heading', { name: 'dezembro de 2026', exact: true })).toBeVisible();
});

test('duas abas refletem alterações de disciplinas', async ({ page, context }) => {
  await subject(page);
  const other = await context.newPage();
  await other.goto('/subjects');
  await page.getByRole('button', { name: 'Editar Cálculo I', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Nome da disciplina').fill('Cálculo II');
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar disciplina', exact: true }).click();
  await expect(other.getByRole('heading', { name: 'Cálculo II', exact: true })).toBeVisible();
  await other.close();
});

test('a conta não expõe o workspace sem autenticação ou configuração', async ({ request }) => {
  const response = await request.get('/api/account/workspace');
  expect(response.status()).toBe(503);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect((await request.put('/api/account/workspace', { data: { document: {}, revision: 0 } })).status()).toBe(503);
});

test('prova guarda horário, peso, nota e tópicos e a nota aparece nas estatísticas', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T12:00:00-03:00') });
  await subject(page);
  await page.goto('/exams');
  await page.getByRole('button', { name: 'Nova prova', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Título', { exact: true }).fill('P1 Cálculo');
  await dialog.getByLabel('Data da prova', { exact: true }).fill('2026-11-20');
  await dialog.getByLabel('Horário', { exact: true }).fill('19:30');
  await dialog.getByLabel('Peso (%)', { exact: true }).fill('40');
  await dialog.getByLabel('Nota obtida', { exact: true }).fill('8,5');
  await dialog.getByLabel('Tópicos cobrados', { exact: true }).fill('Limites e derivadas');
  await dialog.getByRole('combobox', { name: 'Disciplina', exact: true }).selectOption({ label: 'Cálculo I' });
  await dialog.getByRole('button', { name: 'Adicionar prova', exact: true }).click();
  await expect(page.getByText('Nota 8,5/10', { exact: true })).toBeVisible();
  await expect(page.getByText('Limites e derivadas', { exact: true })).toBeVisible();
  await expect(page.getByText('20/11/2026 · 19:30', { exact: true })).toBeVisible();
  await page.goto('/statistics');
  await expect(page.locator('.grade-list')).toContainText('8,5/10');
  await expect(page.getByRole('row', { name: /Cálculo I/ })).toContainText('8,5');
});

test('Pomodoro estuda uma tarefa específica, conta o tempo nela e oferece pausa longa ao fim do ciclo', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T12:00:00-03:00') });
  await subject(page);
  await page.goto('/tasks');
  await page.getByRole('region', { name: 'Suas tarefas', exact: true }).getByRole('button', { name: 'Nova tarefa', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Título', { exact: true }).fill('Lista de limites');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Disciplina', exact: true }).selectOption({ label: 'Cálculo I' });
  await page.getByRole('dialog').getByRole('button', { name: 'Adicionar tarefa', exact: true }).click();
  await page.goto('/settings');
  await page.getByLabel('Foco (minutos)', { exact: true }).fill('1');
  await page.getByLabel('Sessões até a pausa longa', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Salvar preferências', exact: true }).click();
  await page.goto('/pomodoro');
  await page.getByRole('combobox', { name: 'Tarefa ou prova', exact: true }).selectOption({ label: 'Tarefa: Lista de limites' });
  await page.getByRole('button', { name: 'Iniciar foco', exact: true }).click();
  await expect(page.locator('.focus-dial-inner p')).toHaveText('Lista de limites');
  await page.clock.fastForward('01:00');
  await page.getByRole('button', { name: 'Iniciar foco', exact: true }).click();
  await page.clock.fastForward('01:00');
  await expect(page.getByRole('button', { name: 'Iniciar pausa longa', exact: true })).toBeVisible();
  await page.goto('/tasks');
  await expect(page.locator('.entry-row', { hasText: 'Lista de limites' })).toContainText('2 min de foco');
});

test('aula semanal aparece na grade da semana, avisa conflito e vira a próxima aula no início', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T08:00:00-03:00') });
  await subject(page);
  await page.goto('/calendar');
  await page.getByRole('button', { name: 'Nova aula', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Dia da semana', exact: true }).selectOption({ label: 'Sexta' });
  await dialog.getByLabel('Início', { exact: true }).fill('10:00');
  await dialog.getByLabel('Fim', { exact: true }).fill('12:00');
  await dialog.getByLabel('Sala', { exact: true }).fill('B-204');
  await dialog.getByRole('button', { name: 'Adicionar aula', exact: true }).click();
  await page.getByRole('button', { name: 'Semana', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Aula: Cálculo I, 10:00 às 12:00, B-204', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nova aula', exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Dia da semana', exact: true }).selectOption({ label: 'Sexta' });
  await dialog.getByLabel('Início', { exact: true }).fill('11:00');
  await dialog.getByLabel('Fim', { exact: true }).fill('13:00');
  await expect(dialog.getByText('Conflita com Cálculo I (10:00–12:00).', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.goto('/app');
  await expect(page.getByText('Próxima aula: Cálculo I', { exact: true })).toBeVisible();
  await expect(page.getByText('Hoje, 10:00–12:00 · B-204', { exact: true })).toBeVisible();
});

test('plano de estudos distribui blocos para a prova próxima e começa o Pomodoro já vinculado', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-23T07:00:00-03:00') });
  await subject(page);
  await page.goto('/exams');
  await page.getByRole('button', { name: 'Nova prova', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Título', { exact: true }).fill('P1 Cálculo');
  await dialog.getByLabel('Data da prova', { exact: true }).fill('2026-11-26');
  await dialog.getByRole('combobox', { name: 'Disciplina', exact: true }).selectOption({ label: 'Cálculo I' });
  await dialog.getByRole('button', { name: 'Adicionar prova', exact: true }).click();
  await page.goto('/ai');
  const today = page.locator('.plan-day', { hasText: 'Hoje' });
  await expect(today.locator('.plan-blocks li').first()).toContainText('Estudar para P1 Cálculo');
  await expect(today.locator('.plan-blocks li').first()).toContainText('Prova em 3 dias');
  await today.getByRole('link', { name: 'Começar', exact: true }).first().click();
  await expect(page).toHaveURL(/\/pomodoro\?subject=.+&entry=.+/);
  await expect(page.getByRole('combobox', { name: 'Tarefa ou prova', exact: true })).toHaveValue(/.+/);
  await page.getByRole('button', { name: 'Iniciar foco', exact: true }).click();
  await expect(page.locator('.focus-dial-inner p')).toHaveText('P1 Cálculo');
});
