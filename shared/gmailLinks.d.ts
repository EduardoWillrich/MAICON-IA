export function linkDoEmail(conta: string, referencia?: { messageId?: string | null; assunto?: string | null }): string;
export function linkDosRascunhos(conta: string): string;
export function linkDeComposicaoGmail(conta: string, dados: { cco: readonly string[]; assunto: string; corpo?: string }): string;
