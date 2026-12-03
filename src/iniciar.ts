const statusInicial = document.getElementById("maicon-status-inicial");

const demora = window.setTimeout(() => {
  if (statusInicial?.isConnected) {
    statusInicial.textContent = "O Maicon AI está demorando para abrir.";
  }
}, 12000);

void import("./main").catch((erro: unknown) => {
  window.clearTimeout(demora);
  console.error("Falha ao iniciar o Maicon AI", erro);
  if (statusInicial?.isConnected) {
    statusInicial.textContent = "Não foi possível carregar o Maicon AI. Recarregue a página para tentar novamente.";
  }
});
