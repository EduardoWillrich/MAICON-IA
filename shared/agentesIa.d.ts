export type AgenteIa = "operacional" | "comercial" | "pricing" | "documental" | "financeiro" | "qualidade";
export const nomesDosAgentes: Record<AgenteIa, string>;
export function agenteDoPedido(texto: unknown, anterior?: unknown): AgenteIa | null;
export function agenteDaConversa(mensagens: readonly { role: string; content?: unknown }[]): AgenteIa | null;
