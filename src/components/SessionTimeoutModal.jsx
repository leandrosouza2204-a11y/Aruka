import AccessibleModal from "./AccessibleModal";

function SessionTimeoutModal({ locked = false, errorMessage, remainingSeconds, onContinue, onLogout }) {
  return (
    <AccessibleModal
      isOpen
      title={locked ? "Sessão encerrando" : "Sessão prestes a expirar"}
      description={locked ? "Por segurança, entre novamente para acessar o Aruka." : "Por segurança, sua sessão será encerrada automaticamente por inatividade."}
      size="sm"
      closeOnEscape={false}
      closeOnOverlayClick={false}
      showCloseButton={false}
      contentClassName="session-timeout-modal"
      footer={
        <div className="session-timeout-actions">
          {!locked && <button
            className="session-timeout-primary"
            type="button"
            onClick={onContinue}
          >
            Continuar sessão
          </button>}
          {(!locked || errorMessage) && <button
            className="session-timeout-secondary"
            type="button"
            onClick={onLogout}
          >
            {locked ? "Tentar novamente" : "Sair agora"}
          </button>}
        </div>
      }
    >
      {errorMessage && <p className="session-timeout-error" role="alert">{errorMessage}</p>}
      <span className="session-timeout-eyebrow">Segurança</span>
      <strong className="session-timeout-counter">
        {locked ? "Verificando encerramento da sessão..." : `Sua sessão será encerrada em ${remainingSeconds} segundos.`}
      </strong>
    </AccessibleModal>
  );
}

export default SessionTimeoutModal;
