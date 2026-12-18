import { Activity } from "react";
import { useAutoLogout } from "../hooks/useAutoLogout";
import SessionTimeoutModal from "./SessionTimeoutModal";

function AutoLogoutProvider({ children, user }) {
  const { accessBlocked, suspended, showWarning, remainingSeconds, logoutError, continueSession, logoutNow } =
    useAutoLogout({ user });

  if (accessBlocked) {
    return <SessionTimeoutModal locked errorMessage={logoutError} onLogout={() => logoutNow()} />;
  }

  return (
    <Activity mode={suspended ? "hidden" : "visible"}>
      {children}
      {showWarning && (
        <SessionTimeoutModal
          remainingSeconds={remainingSeconds}
          errorMessage={logoutError}
          onContinue={continueSession}
          onLogout={() => logoutNow()}
        />
      )}
    </Activity>
  );
}

export default AutoLogoutProvider;
