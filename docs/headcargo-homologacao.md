# Ambiente de homologação

Atualização de 23/11/2026. O bot bloqueia gravações quando o `server.dcn` adjacente ao executável não corresponde à homologação. A indicação do executável externo descrita no histórico abaixo identifica uma janela, mas não permite gravar nela. Consulte o [inventário nativo e o estado das gravações](mapeamento-nativo-headcargo.md).

Configurado em 18/11/2026 para testar o porte web e o bot usando a instalação indicada pelo usuário.

## Instalação selecionada

O diretório informado contém duas cópias. A seção `[Server]` do `server.dcn` da pasta externa indica outro catálogo; por isso o nome da janela não é suficiente para selecionar o alvo.

A fonte do destino SQL é `C:/Users/Conline47/Downloads/Conline - Homologação/Conline - Homologação/server.dcn`, cujo catálogo indica `HeadCARGO_CONLINE_HOMOLOGACAO`.

Após o usuário identificar expressamente a janela HOMO, o alvo nativo foi configurado como `C:/Users/Conline47/Downloads/Conline - Homologação/Homologação.exe`. A detecção real confirmou um processo correspondente na sessão Windows. Isso verifica o executável, sem comprovar por si só o catálogo utilizado pela conexão nativa. O nome da janela e os dados coincidentes do processo não substituem essa distinção.

Para selecionar essa cópia: `node scripts/configurar-homologacao.mjs --executavel "C:/Users/Conline47/Downloads/Conline - Homologação/Homologação.exe"`. A opção não muda a fonte do destino SQL para o DCN externo.

`node scripts/configurar-homologacao.mjs` lê somente o servidor e o catálogo dessa cópia e configura as variáveis `HC_*` no `.env` local. Não copia senhas do HeadCargo nem altera as variáveis SQL de produção.

## Separação dos ambientes

- `HC_AMBIENTE=homologacao` exige destino SQL explícito com identificação de homologação e distinto do catálogo de produção. Falhas não provocam retorno automático para produção.
- As consultas continuam passando pelo pool protegido de leitura. Não há SQL de escrita neste fluxo.
- O bot limita os processos Windows ao caminho exato configurado e à sessão Windows corrente. Operações exigem uma única janela principal correspondente.
- O bot verifica o nível de elevação do processo antes de controlar a janela. Quando o HeadCargo está elevado e o bot não, informa a incompatibilidade e orienta abrir o aplicativo sem elevação; não tenta elevar silenciosamente o bot. Falha de acesso ao caminho também é distinguida de aplicativo fechado.
- A fila de operações usa `operacoes-homologacao.sqlite`, separada da fila anterior.
- O portal identifica o ambiente no cabeçalho e usa o catálogo de formulários da instalação de homologação.

## Verificação realizada

O usuário foi identificado e o processo `IM2099-25 teste` retornou 50 atividades. As 45 seções disponíveis foram consultadas sem erro, incluindo 107 acompanhamentos e os vínculos de documentos, contatos, responsáveis, taxas e faturas. A listagem encontrou o processo. Build e suíte de testes passaram.

A extração estática recuperou 1.097 definições DFM em 143 arquivos, sem falhas de análise. Três arquivos de conflito de sincronização foram omitidos. Isso descreve a estrutura visual; não comprova a implementação das regras compiladas.

A conclusão da atividade `0062.2` e o preenchimento com persistência pelo aplicativo ainda precisam ser validados na janela dessa instalação. Nenhum resultado de conclusão nativa foi confirmado nesta etapa. A leitura posterior pode verificar o efeito; eventuais gravações devem ocorrer pela interface original do HeadCargo, nunca por UPDATE, INSERT ou DELETE no banco.
