export function botaoDaPergunta(texto: unknown): string;
export function consultaDeAtividade(texto: unknown): boolean;
export function situacaoPedidaDasAtividades(texto: unknown, anterior?: unknown): string;
export function pedidoOrientacaoAtividades(texto: unknown, anterior?: unknown): { numero: string; escopo: "atrasadas" | "hoje" | "abertas" } | null;
