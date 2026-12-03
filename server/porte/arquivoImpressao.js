import { inflateSync } from "node:zlib";

// Delimitadores e tipos de valores do formato binário de componentes Delphi (TPF0).
export function lerArquivoImpressao(comprimido) {
  const dados = inflateSync(comprimido, { maxOutputLength: 16 * 1024 * 1024 });
  if (dados.toString("ascii", 0, 4) !== "TPF0") throw new Error("Formato de impressão desconhecido.");
  const ansi = new TextDecoder("windows-1252");
  let pos = 4;
  const bytes = n => {
    if (n < 0 || pos + n > dados.length) throw new Error("Arquivo de impressão incompleto.");
    const parte = dados.subarray(pos, pos + n);
    pos += n;
    return parte;
  };
  const byte = () => bytes(1)[0];
  const tamanho = () => bytes(4).readUInt32LE();
  const curta = () => ansi.decode(bytes(byte()));
  const lista = ler => {
    const itens = [];
    while (dados[pos] !== 0) itens.push(ler());
    byte();
    return itens;
  };
  function props() {
    const propriedades = Object.create(null);
    for (let chave = curta(); chave; chave = curta()) propriedades[chave] = valor(byte());
    return propriedades;
  }
  function valor(tipo) {
    switch (tipo) {
      case 0: case 13: return null;
      case 1: return lista(() => valor(byte()));
      case 2: return bytes(1).readInt8();
      case 3: return bytes(2).readInt16LE();
      case 4: return bytes(4).readInt32LE();
      case 5: bytes(10); return null;
      case 6: case 7: return curta();
      case 8: return false;
      case 9: return true;
      case 10: return bytes(tamanho());
      case 11: return lista(curta);
      case 12: return ansi.decode(bytes(tamanho()));
      case 14: return lista(() => {
        if (byte() !== 1) throw new Error("Coleção de impressão inválida.");
        if ([2, 3, 4].includes(dados[pos])) valor(byte());
        return props();
      });
      case 15: return bytes(4).readFloatLE();
      case 16: case 19: return Number(bytes(8).readBigInt64LE());
      case 17: case 21: return bytes(8).readDoubleLE();
      case 18: return bytes(tamanho() * 2).toString("utf16le");
      case 20: return bytes(tamanho()).toString("utf8");
      default: throw new Error(`Tipo de propriedade do arquivo de impressão desconhecido (${tipo}).`);
    }
  }
  function objeto(profundidade = 0) {
    if (profundidade > 80) throw new Error("Estrutura de impressão muito profunda.");
    if ((dados[pos] & 0xf0) === 0xf0) {
      const flags = byte();
      if (flags & 2) valor(byte());
    }
    const classe = curta();
    const nome = curta();
    return { classe, nome, props: props(), filhos: lista(() => objeto(profundidade + 1)) };
  }
  return objeto();
}
