'use client';

import { useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Coffee, Pause, Play, ShieldCheck, Timer } from 'lucide-react';
import { Button, Input, ThemeToggle } from '@orbit/design-system';
import { BlankSlate, WorkspaceHeading } from './presentation';
import { limits, workspace, useFocus, useMemoryOnly, useSyncStatus, useWorkspace } from './store';

export function WorkspaceStorageNotice() {
  const memoryOnly = useMemoryOnly();
  return memoryOnly && <p className="work-notice" role="status">O navegador não salvou esta alteração. Ela ficará disponível só até fechar ou recarregar a página.</p>;
}

export function Pomodoro() {
  const { sessions, subjects } = useWorkspace();
  const focus = useFocus();
  const [subjectId, setSubjectId] = useState('');
  const chosen = subjects.some(subject => subject.id === subjectId) ? subjectId : '';
  const subjectName = (id: string) => subjects.find(subject => subject.id === id)?.name;
  const running = focus.state === 'running';

  function toggle() {
    if (running) workspace.pomodoro.pause();
    else workspace.pomodoro.resume();
  }

  const recent = sessions.slice(-4).reverse();

  return <div className="ws-page">
    <WorkspaceHeading title="Pomodoro" description="Reserve um intervalo para estudar com foco." action={<Link href="/settings" className="orbit-button orbit-button--secondary">Ajustar duração</Link>} />
    <div className="focus-layout">
      <section className="ws-panel focus-main" aria-label="Cronômetro Pomodoro" data-mode={focus.mode}>
        <div className="focus-session-state"><span />{focus.status}</div>
        <div className="focus-dial" style={{ '--focus-remaining': `${focus.progress}%` } as CSSProperties}>
          <div className="focus-dial-inner">
            {focus.mode === 'break' ? <Coffee size={22} aria-hidden="true" /> : <Timer size={22} aria-hidden="true" />}
            <p>{focus.mode === 'break' ? 'Pausa' : subjectName(focus.subjectId) ?? 'Tempo de foco'}</p>
            <strong role="timer" aria-label="Tempo restante">{focus.countdown}</strong>
          </div>
        </div>
        <div className="focus-actions">
          {focus.state !== 'idle' ? <>
            <Button onClick={toggle} icon={running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}>{running ? 'Pausar' : 'Retomar'}</Button>
            <Button variant="secondary" onClick={workspace.pomodoro.cancel}>Cancelar sessão</Button>
          </> : <>
            {subjects.length > 0 && <label className="orbit-field focus-subject"><span className="orbit-label">Disciplina estudada</span><select className="orbit-input" value={chosen} onChange={event => setSubjectId(event.target.value)}>
              <option value="">Sem disciplina</option>{subjects.map(subject => <option value={subject.id} key={subject.id}>{subject.name}</option>)}
            </select></label>}
            <Button onClick={() => workspace.pomodoro.start('focus', chosen)} icon={<Play size={16} aria-hidden="true" />}>Iniciar foco</Button>
            <Button variant="secondary" onClick={() => workspace.pomodoro.start('break')}>Iniciar pausa</Button>
          </>}
        </div>
        <span className="orbit-sr-only" role="status">{focus.state === 'idle' ? `${sessions.length} sessões de foco concluídas` : running ? 'Cronômetro em andamento' : 'Cronômetro pausado'}</span>
      </section>
      <aside className="ws-panel focus-history" aria-labelledby="focus-history-title">
        <div className="ws-section-head"><div><h2 id="focus-history-title">Sessões recentes</h2></div><Link href="/statistics" className="ws-text-link" aria-label="Ver estatísticas"><ArrowUpRight size={16} aria-hidden="true" /></Link></div>
        {recent.length ? <ul className="focus-session-list">{recent.map((session, index) => <li key={`${session.endedAt}-${index}`}>
          <Timer size={17} aria-hidden="true" /><span>{new Date(session.endedAt).toLocaleDateString('pt-BR')}{subjectName(session.subjectId) ? ` · ${subjectName(session.subjectId)}` : ''}</span><strong>{Math.floor(session.seconds / 60)} min</strong>
        </li>)}</ul> : <BlankSlate icon={Timer} title="Sem sessões concluídas" description="As sessões de foco completas aparecem aqui." />}
      </aside>
    </div>
  </div>;
}

export function Settings() {
  const { name, focusMinutes, breakMinutes, weeklyGoalMinutes } = useWorkspace();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const memoryOnly = useMemoryOnly();
  const syncing = useSyncStatus() !== 'idle';
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      workspace.savePreferences({ name: String(data.get('name')),
        focusMinutes: Number(data.get('focusMinutes')), breakMinutes: Number(data.get('breakMinutes')),
        weeklyGoalMinutes: Number(data.get('weeklyGoalMinutes')) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar as preferências.');
      return;
    }
    setError('');
    setSaved(true);
  }
  return <div className="ws-page">
    <WorkspaceHeading title="Configurações" description="Ajuste seu espaço de estudos." />
    <div className="settings-layout">
      <form className="ws-panel settings-form" key={JSON.stringify([name, focusMinutes, breakMinutes, weeklyGoalMinutes])} onSubmit={save} onChange={() => setSaved(false)}>
        <section aria-labelledby="settings-profile">
          <h2 id="settings-profile">Perfil</h2>
          <Input label="Nome de exibição" name="name" defaultValue={name} maxLength={limits.displayName} />
        </section>
        <section aria-labelledby="settings-focus">
          <h2 id="settings-focus">Duração do Pomodoro</h2>
          <div className="settings-fields">
            <Input label="Foco (minutos)" name="focusMinutes" type="number" defaultValue={focusMinutes} min="1" max="120" required />
            <Input label="Pausa (minutos)" name="breakMinutes" type="number" defaultValue={breakMinutes} min="1" max="60" required />
          </div>
        </section>
        <section aria-labelledby="settings-goal">
          <h2 id="settings-goal">Meta semanal de foco</h2>
          <Input label="Minutos por semana" name="weeklyGoalMinutes" type="number" defaultValue={weeklyGoalMinutes} min="1" max="3000" required />
        </section>
        {error && <p role="alert">{error}</p>}
        <div className="settings-actions"><p role="status">{saved && !memoryOnly ? 'Preferências salvas.' : ''}</p><Button type="submit">Salvar preferências</Button></div>
      </form>
      <div className="settings-side">
        <section className="ws-panel settings-info" aria-labelledby="settings-appearance"><div className="ws-section-head"><div><h2 id="settings-appearance">Aparência</h2><p>Alterne entre os temas claro e escuro.</p></div><ThemeToggle /></div></section>
        <section className="ws-panel settings-info" aria-labelledby="settings-data"><ShieldCheck size={22} aria-hidden="true" />{syncing
          ? <><h2 id="settings-data">Dados na sua conta</h2><p>Disciplinas, tarefas, provas, sessões e preferências ficam salvos na conta e aparecem em qualquer aparelho em que você entrar.</p></>
          : <><h2 id="settings-data">Dados no navegador</h2><p>Limpar os dados do site remove os registros e as preferências do Orbit.</p></>}</section>
      </div>
    </div>
  </div>;
}
