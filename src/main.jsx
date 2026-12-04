import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { ConfirmProvider } from "./components/ConfirmDialog.jsx";
import { ToastProvider } from "./components/ToastProvider.jsx";
import { ThemeProvider } from "./theme/ThemeContext.jsx";
import "./index.css";
import "./professional-premium.css";
import "./theme/lightPremium.css";
import "./theme/navigationLightPremium.css";
import "./theme/studentsLightPremium.css";
import "./theme/scheduleLightPremium.css";
import "./theme/workoutsLightPremium.css";
import "./theme/exercisesLightPremium.css";
import "./theme/assessmentsLightPremium.css";
import "./theme/contactLightPremium.css";
import "./theme/financeLightPremium.css";
import "./theme/managementPlansLightPremium.css";
import "./theme/administrationLightPremium.css";
import "./theme/authenticationLightPremium.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <App />
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);
