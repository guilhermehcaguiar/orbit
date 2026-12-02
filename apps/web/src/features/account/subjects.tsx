'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton, Input } from '@orbit/design-system';
import { BlankSlate, EditorDialog, WorkspaceHeading } from '@/features/workspace/presentation';
import { accountMessages, subjectLimits, type AccountSubject as Subject } from '@orbit/contracts';

async function request<T>(path = '', options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/account/subjects${path}`, { ...options, cache: 'no-store', headers: { 'Content-Type': 'application/json' } });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(typeof data?.message === 'string' ? data.message : accountMessages.failed);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function AccountSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState<Subject | 'new' | null>(null);
  const [removing, setRemoving] = useState<Subject | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    request<Subject[]>('', { signal: controller.signal }).then(setSubjects).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Falha na conexão.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const id = editor && editor !== 'new' ? editor.id : undefined;
    setBusy(true);
    setError('');
    try {
      const subject = await request<Subject>(id ? `/${id}` : '', { method: id ? 'PUT' : 'POST', body: JSON.stringify({ name: String(data.get('name')), teacher: String(data.get('teacher')) }) });
      setSubjects(current => id ? current.map(item => item.id === id ? subject : item) : [...current, subject]);
      setEditor(null);
      setNotice('Disciplina salva na sua conta.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao salvar.'); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!removing || busy) return;
    setBusy(true);
    setError('');
    try {
      await request(`/${removing.id}`, { method: 'DELETE' });
      setSubjects(current => current.filter(item => item.id !== removing.id));
      setRemoving(null);
      setNotice('Disciplina removida da sua conta.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao remover.'); }
    finally { setBusy(false); }
  }

  return <div className="ws-page">
    <WorkspaceHeading title="Disciplinas da minha conta" description="Estas disciplinas ficam salvas na conta e podem ser acessadas em outros dispositivos." action={<Button disabled={loading || busy || Boolean(error)} icon={<Plus size={17} aria-hidden="true" />} onClick={() => setEditor('new')}>Nova disciplina</Button>} />
    <p className="work-notice">Estas disciplinas ficam salvas na conta e aparecem em qualquer dispositivo. Tarefas, provas e sessões de foco ficam separadas por conta neste navegador.</p>
    <p role="status" className="orbit-sr-only">{notice}</p>
    {error && <div role="alert" className="work-notice"><p>{error}</p>{!editor && !removing && <Button variant="secondary" onClick={() => { setError(''); setLoading(true); setRetry(value => value + 1); }}>Tentar novamente</Button>}</div>}
    {loading ? <p role="status">Carregando disciplinas…</p> : !error && subjects.length === 0 ? <div className="ws-panel"><BlankSlate icon={BookOpen} title="Nenhuma disciplina na conta" description="Adicione sua primeira disciplina para acessá-la em outros dispositivos." /></div> :
      <ul className="subject-grid">{subjects.map((subject, index) => <li className="ws-panel subject-tile" data-color={index % 3} key={subject.id}>
        <h2>{subject.name}</h2>{subject.teacher && <p>{subject.teacher}</p>}
        <div className="ws-icon-actions"><IconButton disabled={busy} label={`Editar ${subject.name}`} onClick={() => { setError(''); setEditor(subject); }}><Pencil size={17} aria-hidden="true" /></IconButton><IconButton disabled={busy} label={`Remover ${subject.name}`} onClick={() => { setError(''); setRemoving(subject); }}><Trash2 size={17} aria-hidden="true" /></IconButton></div>
      </li>)}</ul>}
    {editor && <EditorDialog title={editor === 'new' ? 'Nova disciplina' : 'Editar disciplina'} onClose={() => { if (!busy) { setError(''); setEditor(null); } }} focusField>
      <form className="ws-form" onSubmit={save}>
        <Input label="Nome da disciplina" name="name" defaultValue={editor === 'new' ? '' : editor.name} required maxLength={subjectLimits.name} />
        <Input label="Professor(a)" name="teacher" defaultValue={editor === 'new' ? '' : editor.teacher} maxLength={subjectLimits.teacher} />
        {error && <p role="alert">{error}</p>}
        <div className="ws-form-actions"><Button disabled={busy} variant="secondary" onClick={() => { setError(''); setEditor(null); }}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar disciplina'}</Button></div>
      </form>
    </EditorDialog>}
    {removing && <EditorDialog title={`Remover ${removing.name}?`} onClose={() => { if (!busy) { setError(''); setRemoving(null); } }}>
      <p className="ws-dialog-copy">A disciplina será removida da sua conta.</p>
      {error && <p role="alert">{error}</p>}
      <div className="ws-form-actions"><Button disabled={busy} variant="secondary" onClick={() => { setError(''); setRemoving(null); }}>Cancelar</Button><Button disabled={busy} className="ws-danger" onClick={remove}>{busy ? 'Removendo…' : 'Confirmar remoção'}</Button></div>
    </EditorDialog>}
  </div>;
}
