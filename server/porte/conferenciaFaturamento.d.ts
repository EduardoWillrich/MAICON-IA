export function pedidoConferenciaFaturamento(mensagens: readonly {role:string;content?:unknown}[]): {numero:string} | null;
export type ResultadoConferencia = { resposta:string; tabelas:{titulo:string; linhas:Record<string,unknown>[]}[] };
export function textoConferencia(resultado:ResultadoConferencia,numero:string): string;
