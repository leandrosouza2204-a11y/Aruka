export function shouldShowUpdatePrompt({
  hasWaitingWorker,
  activeWorkout = false,
  updateDismissed = false,
} = {}) {
  if (!hasWaitingWorker) return false;
  if (activeWorkout) return false;
  if (updateDismissed) return false;
  return true;
}

export function getUpdatePromptCopy(status = "idle", standalone = false) {
  if (status === "waiting") return {
    title: "Atualização aguardando ativação",
    description: standalone
      ? "Salve suas alterações, feche as abas e janelas abertas do Aruka e reabra o aplicativo instalado."
      : "Salve suas alterações, feche todas as abas do Aruka e reabra o site para concluir a atualização.",
    actionLabel: "Tentar ativar novamente",
    laterLabel: "Depois",
  };
  if (status === "activated") return {
    title: "Nova versão ativada",
    description: "Salve suas alterações e recarregue esta página para usar a nova versão do Aruka.",
    actionLabel: "Recarregar",
    laterLabel: "Depois",
  };
  if (status === "updating") return {
    title: "Atualizando o Aruka",
    description: "Aguardando a ativação da nova versão…",
    actionLabel: "Atualizando…",
    laterLabel: "Depois",
  };
  if (status === "error") return {
    title: "Não foi possível solicitar a atualização",
    description: "Tente novamente quando estiver pronto para recarregar o Aruka.",
    actionLabel: "Tentar novamente",
    laterLabel: "Depois",
  };
  return {
    title: "Nova versão disponível",
    description: "Atualize quando for conveniente para usar a versão mais recente do Aruka.",
    actionLabel: "Atualizar",
    laterLabel: "Depois",
  };
}
