export type AgenteIa = "operacional" | "comercial" | "pricing" | "documental" | "financeiro" | "qualidade" | "pessoal" | "catalogo";
export const nomesDosAgentes: Record<AgenteIa, string>;
export function pedidoPendenciasFinanceiras(texto: unknown, visao: string): { cliente: string } | null;
export function agenteDoPedido(texto: unknown, anterior?: unknown): AgenteIa | null;
export function agenteDaConversa(mensagens: readonly { role: string; content?: unknown }[]): AgenteIa | null;
export function modoPessoal(mensagens: readonly { role: string; content?: unknown }[]): boolean;
