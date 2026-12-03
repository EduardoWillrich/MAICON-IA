# Inventário nativo do HeadCargo em homologação

Inventário de PE/DFM atualizado em 23/11/2026 com os arquivos da instalação cujo `server.dcn` aponta para `HeadCARGO_CONLINE_HOMOLOGACAO`.

- 143 arquivos analisados, 1.097 definições DFM e 870 classes de formulário. A leitura dos recursos terminou sem falha de análise.
- 104.763 componentes, 74.502 ocorrências de campos e 5.679 entradas de ações. As contagens incluem componentes de dados, colunas e controles repetidos em telas diferentes.
- O inventário indica arquivo, recurso, classe e caminho do controle. Quando o recurso declara o vínculo, registra o campo, a fonte de dados, a ação associada e o nome do evento. Campos ou comandos criados em execução e o comportamento dos handlers não podem ser confirmados pelo DFM.

O inventário completo está em `data/headcargo-inventario-homologacao.json`. O catálogo de trabalho com as propriedades recuperadas está em `server/porte/catalogo.homologacao.json.gz`. A Biblioteca de telas mostra campos e ações dos formulários disponíveis no catálogo Web. As entradas são mapeamentos estáticos e não podem ser executadas diretamente.

O REA identificou o `Desktop.exe` pesquisado como PE x86, com SHA-256 `14c1c07977d74f2f04a6d836cb216242f592853a076d5ad8cfbde4f01658a128`. A evidência local dos recursos do executável é `data/headcargo-rea-desktop.json` (`ev_45e3f26eaef8b05119d78b857ec7a87eb66527fa0bb293b2d2e43c340c377cfd`). Os módulos foram lidos pelo extrator DFM do projeto.

## Estado das gravações

| Fluxo | Evidência disponível | Estado |
| --- | --- | --- |
| Novo processo | Fila persistente, perfil de UI Automation, identidade e catálogo nativos, conferência da modalidade e dos campos antes de confirmar e consulta posterior do registro criado | Aguarda perfil e teste na sessão dedicada |
| Comercial e ofertas | 12 campos do editor Web vinculados a versões de propostas ou a ofertas no formulário `frmImPropostaPrincipal`. O DFM mostra ações diferentes com nomes visíveis repetidos | A interface prepara alterações. O salvamento nativo continua sem adaptador validado |
| Operacional, financeiro e demais módulos | Definições de formulários, componentes, campos e ações recuperadas. Alguns módulos já oferecem consultas no portal | Seletores, efeitos de cada comando e persistência precisam de validação por fluxo |
| Bot legado | Preenchimento e ações de atividade pelo aplicativo. Algumas rotinas usam mouse, teclado e janela em primeiro plano | O destino nativo passa pela trava de homologação. O fluxo não foi convertido para execução dedicada em segundo plano |

Nesta máquina, a sessão Windows 1 era a única acessível e rodava `Homologação.exe` na pasta externa. O `server.dcn` dessa pasta aponta para `HeadCARGO_CARPO_LOG`, enquanto o da pasta interna aponta para `HeadCARGO_CONLINE_HOMOLOGACAO`. Os dois executáveis têm o mesmo hash. O destino SQL da API e o nome do executável não identificam, por si, a conexão da janela nativa.

O bot compara o `server.dcn` adjacente com o destino de homologação antes de aceitar gravações. A criação web também exige a sessão Windows e o catálogo comprovados na janela e interrompe a execução se os controles ou os valores divergirem. Nenhuma gravação foi realizada durante o inventário. A consulta do processo `IM2099-25 teste` confirmou um único registro em `HeadCARGO_CONLINE_HOMOLOGACAO`.
