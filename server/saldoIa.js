import { usoIaDesde } from "./conversas.js";

export function inicioDoDiaPacifico(agora = new Date()) {
  const dia = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
  const meioDia = new Date(`${dia}T12:00:00Z`);
  const horaLocal = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(meioDia));
  const deslocamento = 12 - horaLocal;
  return new Date(Date.parse(`${dia}T00:00:00Z`) + deslocamento * 3600000).toISOString();
}

export function restante(usados, limite) {
  const usado = Math.max(0, Number(usados) || 0);
  const teto = Math.max(0, Number(limite) || 0);
  return Math.max(0, teto - usado);
}

export async function saldoIa() {
  const openai = usoIaDesde("openai", inicioDoDiaPacifico());
  return {
    openai: {
      ativo: Boolean(String(process.env.OPENAI_API_KEY || "").trim()),
      pedidos: openai.pedidos,
      tokens: openai.tokens,
    },
  };
}
