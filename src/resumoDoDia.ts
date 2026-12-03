import { aberturaDaPergunta } from "../server/pedidoMeuDia.js";
import type { DiaPainel } from "./PainelTi";

const cumprimentos: Record<string, string> = {
  "bom dia": "Bom dia",
  "boa tarde": "Boa tarde",
  "boa noite": "Boa noite",
  oi: "Oi",
  ola: "Olá",
};

export function resumoDoDia(dia: DiaPainel, pergunta: string): string {
  const { cumprimento, perguntouComoEsta } = aberturaDaPergunta(pergunta);
  const primeiroNome = dia.nome.trim().split(/\s+/, 1)[0];
  const nome = primeiroNome ? `, ${primeiroNome[0].toLocaleUpperCase("pt-BR")}${primeiroNome.slice(1).toLocaleLowerCase("pt-BR")}` : "";
  const saudacao = cumprimentos[cumprimento] ? `${cumprimentos[cumprimento]}${nome}! ` : "";
  const abertura = `${saudacao}${perguntouComoEsta ? "Tudo certo por aqui. " : ""}`;
  if (dia.vazio) {
    return `${abertura}${dia.nome ? "Conferi sua agenda no HeadCargo e não encontrei nenhuma atividade pendente no seu nome." : dia.vazio}`;
  }

  const total = (id: string) => dia.chips.find((chip) => chip.id === id)?.valor ?? 0;
  const hoje = total("hoje");
  const atrasadas = total("atrasada");
  const semana = total("semana");
  const prazos = [hoje ? `${hoje} ${hoje === 1 ? "atividade vence" : "atividades vencem"} hoje.` : "Nenhuma atividade vence hoje."];
  if (atrasadas) prazos.push(`Você tem ${atrasadas} ${atrasadas === 1 ? "atividade atrasada" : "atividades atrasadas"}.`);
  if (semana) prazos.push(`${semana === 1 ? "Mais 1 atividade vence" : `Mais ${semana} atividades vencem`} nos próximos 7 dias.`);

  if (!atrasadas && !hoje && !semana) {
    if (dia.grupos.some((grupo) => grupo.id === "depois")) prazos.push("Há atividades com prazo mais adiante.");
    if (dia.grupos.some((grupo) => grupo.id === "sem_data")) prazos.push("Há atividades em aberto sem previsão de conclusão.");
  }
  const proximoPasso = hoje && atrasadas ? "Eu começaria pelo que vence hoje e depois revisaria os atrasos."
    : atrasadas && !hoje ? "Eu começaria revisando os atrasos." : "";
  return `${abertura}${hoje ? "Na sua agenda, " + prazos.join(" ") : prazos.join(" ")}${proximoPasso ? `\n\n${proximoPasso}` : ""}`;
}
