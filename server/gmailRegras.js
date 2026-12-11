import { chamarGmail, confirmarPreviaGmail, guardarPreviaGmail } from "./gmailArquivo.js";

const codigoEscopo = "gmail_settings_required";
const invalido = mensagem => Object.assign(new Error(mensagem), { status: 400 });
const respostaIncompleta = mensagem => Object.assign(new Error(mensagem), { status: 502 });

function normalizarRegra(dados) {
  const marcador = typeof dados?.marcador === "string" ? dados.marcador.trim() : "";
  if (!marcador || marcador.length > 100 || /[\x00-\x1f]/.test(marcador) || marcador.split("/").some(parte => !parte.trim() || parte !== parte.trim())) {
    throw invalido("Informe um marcador de até 100 caracteres, como Chamados Sirius/Novos.");
  }
  if (!Array.isArray(dados.criterios) || dados.criterios.length > 8) throw invalido("Informe até 8 critérios para a regra.");
  const criterios = dados.criterios.map(item => {
    const from = typeof item?.remetente === "string" ? item.remetente.trim().toLowerCase() : "";
    const assuntos = Array.isArray(item?.assuntos) ? item.assuntos : typeof item?.assunto === "string" && item.assunto.trim() ? [item.assunto] : [];
    if ((!from && !assuntos.length) || (from && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(from)) || from.length > 254 || assuntos.length > 5 ||
      assuntos.some(assunto => typeof assunto !== "string" || !assunto.trim() || assunto.length > 160 || /[\x00-\x1f"\\]/.test(assunto))) {
      throw invalido("Cada filtro precisa de um e-mail de remetente ou de um texto para buscar no assunto.");
    }
    const termos = [...new Set(assuntos.map(assunto => assunto.trim().replace(/\s+/g, " ")))];
    const criterio = from ? { from } : {};
    if (termos.length === 1) criterio.subject = termos[0];
    if (termos.length > 1) criterio.query = termos.map(termo => `subject:"${termo}"`).join(" AND ");
    return criterio;
  });
  return { marcador, criterios, arquivar: criterios.length > 0 && dados.arquivar === true };
}

export function prepararRegraGmail(email, dados) {
  const lote = Array.isArray(dados?.regras);
  const lista = lote ? dados.regras : [dados];
  if (!lista.length || lista.length > 8) throw invalido("Informe de 1 a 8 marcadores na prévia.");
  const regras = lista.map(normalizarRegra);
  const id = guardarPreviaGmail(email, "regra", { regras, lote });
  return lote ? { id, regras } : { id, ...regras[0] };
}

async function gmailJson(token, caminho, corpo) {
  const opcoes = corpo === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
  };
  const resposta = await chamarGmail(token, caminho, opcoes, codigoEscopo);
  const texto = await resposta.text();
  if (!texto.trim()) return {};
  try {
    const dados = JSON.parse(texto);
    if (dados && typeof dados === "object" && !Array.isArray(dados)) return dados;
  } catch (erro) {
    if (!(erro instanceof SyntaxError)) throw erro;
  }
  throw respostaIncompleta("O Gmail enviou uma resposta incompleta. Tente confirmar novamente.");
}

async function localizarMarcador(token, nome) {
  const { labels = [] } = await gmailJson(token, "/labels");
  return labels.find(item => item.type === "user" && item.name.toLowerCase() === nome.toLowerCase());
}

const igual = (a, b) => {
  const campos = objeto => Object.entries(objeto ?? {}).filter(([, valor]) => !Array.isArray(valor) || valor.length).sort(([x], [y]) => x.localeCompare(y));
  return JSON.stringify(campos(a)) === JSON.stringify(campos(b));
};

export function confirmarRegraGmail(email, token, id) {
  return confirmarPreviaGmail(email, id, "regra", async ({ regras, lote }) => {
    const { filter: filtros = [] } = regras.some(regra => regra.criterios.length) ? await gmailJson(token, "/settings/filters") : {};
    const confirmados = new Map();
    async function obterMarcador(nome) {
      const chave = nome.toLowerCase();
      if (confirmados.has(chave)) return confirmados.get(chave);
      let marcador = await localizarMarcador(token, nome);
      if (!marcador) {
        const separador = nome.lastIndexOf("/");
        if (separador >= 0) await obterMarcador(nome.slice(0, separador));
        try {
          marcador = await gmailJson(token, "/labels", { name: nome, labelListVisibility: "labelShow", messageListVisibility: "show" });
        } catch (erro) {
          if (erro.status !== 409) throw erro;
        }
        if (!marcador?.id) marcador = await localizarMarcador(token, nome);
      }
      if (!marcador?.id) throw respostaIncompleta("O Gmail ainda não confirmou o marcador. Tente confirmar novamente.");
      confirmados.set(chave, marcador);
      return marcador;
    }
    let criados = 0;
    const marcadores = [];
    for (const regra of regras) {
      const marcador = await obterMarcador(regra.marcador);
      marcadores.push(marcador.name || regra.marcador);
      const action = { addLabelIds: [marcador.id], ...(regra.arquivar ? { removeLabelIds: ["INBOX"] } : {}) };
      for (const criteria of regra.criterios) {
        const corresponde = item => igual(item.criteria, criteria) && igual(item.action, action);
        if (filtros.some(corresponde)) continue;
        let criado = await gmailJson(token, "/settings/filters", { criteria, action });
        if (!criado.id) {
          const { filter = [] } = await gmailJson(token, "/settings/filters");
          criado = filter.find(corresponde);
        }
        if (!criado?.id) throw respostaIncompleta("O Gmail ainda não confirmou o filtro. Tente confirmar novamente.");
        filtros.push({ criteria, action });
        criados++;
      }
    }
    const total = regras.reduce((soma, regra) => soma + regra.criterios.length, 0);
    return { ...(lote ? { marcadores: [...new Set(marcadores)] } : { marcador: marcadores[0] }), criados, total };
  });
}
