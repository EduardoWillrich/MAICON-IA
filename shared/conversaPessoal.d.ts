export type ReferenciaPessoal = { tipo: "email"; id: string } | { tipo: "rotina"; id: number };
export function ocultarIdsPessoais(texto: string): string;
export function validarReferenciaPessoal(referencia: unknown): ReferenciaPessoal | undefined;
