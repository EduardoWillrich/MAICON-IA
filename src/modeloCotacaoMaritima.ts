export type RotaMaritima = { origem: string; destino: string };

export type ArmadorParaCotacao = {
  nome: string;
  destinatarios: readonly string[];
};

export type PedidoCotacaoMaritima = { rota: RotaMaritima; armador: ArmadorParaCotacao };

export type ModeloCotacaoMaritima = {
  armador: string;
  destinatarios: readonly string[];
  assunto: string;
  corpo: string;
  rota?: RotaMaritima;
};

export type CamposCotacao = { mercadoria: string; equipamento: string; peso: string; embarque: string };

export const CAMPOS_COTACAO: readonly { chave: keyof CamposCotacao; rotulo: string; exemplo: string }[] = [
  { chave: "mercadoria", rotulo: "Mercadoria", exemplo: "Ex.: peças automotivas" },
  { chave: "equipamento", rotulo: "Equipamento e quantidade ou volume", exemplo: "Ex.: 2x 40HC" },
  { chave: "peso", rotulo: "Peso bruto", exemplo: "Ex.: 18.500 kg" },
  { chave: "embarque", rotulo: "Previsão de embarque", exemplo: "Ex.: 2ª quinzena de janeiro" },
];

const SOLICITADOS = ["Valor do frete", "Taxas aplicáveis", "Disponibilidade", "Tempo de trânsito", "Free time", "Validade da tarifa"];

export function montarModeloCotacaoMaritima({rota,armador}:PedidoCotacaoMaritima):ModeloCotacaoMaritima {
  const assunto = `Cotação de frete marítimo · ${rota.origem} → ${rota.destino}`;
  const corpo = [
    `Olá, equipe ${armador.nome}.`,
    "",
    "Poderiam enviar uma cotação de frete marítimo para o embarque abaixo?",
    "",
    `Porto de origem: ${rota.origem}`,
    `Porto de destino: ${rota.destino}`,
    "Mercadoria: [preencher]",
    "Equipamento e quantidade ou volume: [preencher]",
    "Peso bruto: [preencher]",
    "Previsão de embarque: [preencher]",
    "",
    "Por favor, informem o valor do frete, as taxas aplicáveis, a disponibilidade, o tempo de trânsito, o free time e a validade da tarifa.",
    "",
    "Atenciosamente,",
    "Conline",
  ].join("\n");
  return { armador: armador.nome, destinatarios: [...armador.destinatarios], assunto, corpo, rota: { ...rota } };
}

export function rotaDoModelo(modelo: ModeloCotacaoMaritima): RotaMaritima {
  if (modelo.rota) return modelo.rota;
  const linha = (rotulo: string) => modelo.corpo.match(new RegExp(`^${rotulo}: (.+)$`, "m"))?.[1]?.trim() ?? "";
  return { origem: linha("Porto de origem"), destino: linha("Porto de destino") };
}

export function corpoDaCotacao(modelo: ModeloCotacaoMaritima, campos: CamposCotacao) {
  return CAMPOS_COTACAO.reduce((corpo, { chave, rotulo }) => {
    const valor = campos[chave].trim();
    return valor ? corpo.replace(`${rotulo}: [preencher]`, `${rotulo}: ${valor}`) : corpo;
  }, modelo.corpo);
}

const esc = (valor: string) => valor
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function porto(valor: string) {
  const corte = valor.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return corte ? { nome: corte[1].trim() || valor, codigo: corte[2].trim() } : { nome: valor || "—", codigo: "" };
}

const celula = (rotulo: string, valor: string, vazio: boolean) =>
  `<td style="width:50%;padding:16px 22px;border-top:1px solid #e6e9f0;vertical-align:top;"><div style="color:#6b7385;font-size:14px;">${esc(rotulo)}</div><div style="margin-top:3px;font-weight:700;font-size:16px;color:${vazio ? "#9aa1b0" : "#1d2433"};">${esc(valor)}</div></td>`;

export function htmlDaCotacao(modelo: ModeloCotacaoMaritima, campos: CamposCotacao, data = new Date()) {
  const rota = rotaDoModelo(modelo);
  const origem = porto(rota.origem);
  const destino = porto(rota.destino);
  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" }).format(data);
  const meta = [["Armador", modelo.armador], ["Data", hoje]];
  const grade = [];
  for (let i = 0; i < CAMPOS_COTACAO.length; i += 2) {
    grade.push(`<tr>${CAMPOS_COTACAO.slice(i, i + 2).map(({ chave, rotulo }) => {
      const valor = campos[chave].trim();
      return celula(rotulo, valor || "A informar", !valor);
    }).join("")}</tr>`);
  }
  const solicitados = [];
  for (let i = 0; i < SOLICITADOS.length; i += 2) {
    solicitados.push(`<tr>${SOLICITADOS.slice(i, i + 2).map(item =>
      `<td style="width:50%;padding:14px 22px;border-top:1px solid #e6e9f0;font-size:16px;font-weight:600;color:#1d2433;"><span style="display:inline-block;width:8px;height:8px;margin-right:10px;border-radius:50%;background:#e8302d;vertical-align:middle;"></span>${esc(item)}</td>`).join("")}</tr>`);
  }
  const marcaPorto = (item: { nome: string; codigo: string }, rotulo: string, alinhar: string) =>
    `<td style="padding:24px 28px;vertical-align:top;"${alinhar}><div style="color:#6b7385;font-size:14px;">${rotulo}</div><div style="font-size:28px;font-weight:800;">${esc(item.nome)}</div>${item.codigo ? `<div style="color:#6b7385;font-size:14px;">${esc(item.codigo)}</div>` : ""}</td>`;
  return `<!DOCTYPE html><html><body style="margin:0;padding:16px;background:#f4f5f9;font-family:'Segoe UI',Arial,sans-serif;color:#1d2433;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:920px;margin:0 auto;">
<tr><td style="background:#fff;border:1px solid #e6e9f0;border-bottom:6px solid #e8302d;border-radius:20px;padding:32px 36px;">
<table role="presentation" width="100%"><tr>
<td style="vertical-align:top;"><img src="cid:logo-conline" alt="Conline" height="72" style="display:block;height:72px;width:auto;border:0;"/><div style="margin-top:12px;font-size:26px;font-weight:700;">Cotação de frete marítimo</div></td>
<td style="vertical-align:top;background:#f4f5f9;border-radius:14px;padding:16px 20px;" align="right">${meta.map(([rotulo, valor]) =>
    `<div style="font-size:16px;margin:0 0 6px;"><span style="color:#6b7385;">${esc(rotulo)}</span> <strong>${esc(valor)}</strong></div>`).join("")}</td>
</tr></table></td></tr>
<tr><td style="height:14px;"></td></tr>
<tr><td style="background:#fff;border:1px solid #e6e9f0;border-radius:20px;padding:28px 32px;font-size:16px;line-height:1.55;color:#1d2433;">Olá, equipe ${esc(modelo.armador)}.<br><br>Poderiam enviar uma cotação de frete marítimo para o embarque abaixo?</td></tr>
<tr><td style="height:14px;"></td></tr>
<tr><td style="background:#fff;border:1px solid #e6e9f0;border-radius:20px;overflow:hidden;">
<table role="presentation" width="100%"><tr>
${marcaPorto(origem, "Origem", "")}
<td style="padding:24px 8px;text-align:center;color:#6b7385;font-size:14px;font-weight:600;" valign="middle">Frete marítimo<div style="margin-top:10px;border-top:2px dashed #e8302d;"></div></td>
${marcaPorto(destino, "Destino", ' align="right"')}
</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${grade.join("")}</table>
</td></tr>
<tr><td style="height:14px;"></td></tr>
<tr><td style="background:#fff;border:1px solid #e6e9f0;border-radius:20px;overflow:hidden;">
<div style="background:#e8302d;color:#fff;font-size:18px;font-weight:700;padding:20px 28px;">Informações solicitadas</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${solicitados.join("")}</table>
</td></tr>
<tr><td style="height:14px;"></td></tr>
<tr><td style="background:#fff;border:1px solid #e6e9f0;border-radius:20px;padding:24px 32px;font-size:16px;line-height:1.55;color:#1d2433;">Atenciosamente,<br><strong>Conline</strong></td></tr>
<tr><td style="padding:16px 8px 0;text-align:center;color:#6b7385;font-size:14px;">Conline · Cotação de frete marítimo</td></tr>
</table></body></html>`;
}
