/**
 * Contrato da Subject da conta: o que a web envia, o que a API aceita e as mensagens que chegam à tela.
 * A Subject do Workspace local tem tipo próprio e não depende deste contrato (ADR-007).
 */

export const subjectLimits = { name: 100, teacher: 100 } as const;

/** Maior corpo JSON aceito pelo gateway da conta, em bytes. */
export const accountBodyLimit = 4096;

export interface AccountSubject { id: string; name: string; teacher: string }
export interface AccountSubjectInput { name: string; teacher: string }

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

/** Corpo das respostas de erro da conta: `message` sempre pode ser exibida. */
export interface AccountError { message: string }

export const accountMessages = {
  unavailable: 'Acesso à conta indisponível.',
  invalidOrigin: 'Origem inválida.',
  signIn: 'Entre na sua conta.',
  sessionExpired: 'Sua sessão expirou. Entre novamente.',
  tooLarge: 'Registro muito grande.',
  invalidSubject: 'Confira os dados da disciplina.',
  subjectNotFound: 'Disciplina não encontrada.',
  connection: 'A conexão com sua conta está indisponível. Tente novamente.',
  failed: 'Não foi possível acessar sua conta.',
} as const;

const fail = (message: string): Checked<never> => ({ ok: false, message });

/** Normaliza e valida uma Subject da conta: apara espaços, exige nome e recusa campos extras. */
export function checkSubjectInput(input: unknown): Checked<AccountSubjectInput> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return fail(accountMessages.invalidSubject);
  const { name, teacher = '', ...extra } = input as Record<string, unknown>;
  if (Object.keys(extra).length) return fail(accountMessages.invalidSubject);
  if (typeof name !== 'string' || typeof teacher !== 'string') return fail(accountMessages.invalidSubject);
  const value = { name: name.trim(), teacher: teacher.trim() };
  if (!value.name) return fail('Informe o nome da disciplina.');
  if (value.name.length > subjectLimits.name) return fail(`O nome da disciplina deve ter até ${subjectLimits.name} caracteres.`);
  if (value.teacher.length > subjectLimits.teacher) return fail(`O nome do(a) professor(a) deve ter até ${subjectLimits.teacher} caracteres.`);
  return { ok: true, value };
}
