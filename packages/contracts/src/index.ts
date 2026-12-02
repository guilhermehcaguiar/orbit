/**
 * Contratos da conta: o que a web envia, o que a API aceita e as mensagens que chegam à tela.
 * O Workspace é sincronizado como um documento por conta, com revisão para detectar edições concorrentes.
 */

/** Maior documento de Workspace aceito, em bytes de JSON. */
export const workspaceDocumentLimit = 512 * 1024;

/** Maior corpo JSON aceito pelo gateway da conta por recurso, em bytes. */
export const accountBodyLimits = { workspace: workspaceDocumentLimit + 1024 } as const;

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

/** Documento salvo na conta; `revision` 0 quando a conta ainda não tem Workspace. */
export interface WorkspaceSnapshot { document: Record<string, unknown> | null; revision: number }

/** Gravação condicionada: só aplica se a revisão no servidor ainda for `revision`. */
export interface WorkspaceSave { document: Record<string, unknown>; revision: number }

/** Resposta de uma gravação: a nova revisão, ou o documento atual quando outro aparelho gravou antes. */
export type WorkspaceSaveResult = { saved: true; revision: number } | { saved: false; document: Record<string, unknown>; revision: number };

/** Corpo das respostas de erro da conta: `message` sempre pode ser exibida. */
export interface AccountError { message: string }

export const accountMessages = {
  unavailable: 'Acesso à conta indisponível.',
  invalidOrigin: 'Origem inválida.',
  signIn: 'Entre na sua conta.',
  sessionExpired: 'Sua sessão expirou. Entre novamente.',
  tooLarge: 'Seus dados passaram do limite de armazenamento da conta.',
  invalidWorkspace: 'Os dados do espaço de estudos são inválidos.',
  connection: 'A conexão com sua conta está indisponível. Tente novamente.',
  failed: 'Não foi possível acessar sua conta.',
} as const;

// Disponível no navegador e no Node; declarado aqui para manter o pacote sem tipos de ambiente.
declare const TextEncoder: new () => { encode(input: string): { length: number } };

const fail = (message: string): Checked<never> => ({ ok: false, message });
const plainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Confere a forma de uma gravação. O conteúdo de cada registro é normalizado pela web ao ler o documento. */
export function checkWorkspaceSave(input: unknown): Checked<WorkspaceSave> {
  if (!plainObject(input)) return fail(accountMessages.invalidWorkspace);
  const { document, revision, ...extra } = input;
  if (Object.keys(extra).length || !plainObject(document)) return fail(accountMessages.invalidWorkspace);
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0) return fail(accountMessages.invalidWorkspace);
  if (new TextEncoder().encode(JSON.stringify(document)).length > workspaceDocumentLimit) return fail(accountMessages.tooLarge);
  return { ok: true, value: { document, revision } };
}
