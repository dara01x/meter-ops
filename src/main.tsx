import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { SessionProvider } from "@/app/session";
import "./index.css";
import { registerServiceWorker, watchInstallPrompt } from "@/lib/install";

registerServiceWorker();
watchInstallPrompt();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <SessionProvider>
          <App />
        </SessionProvider>
      </LanguageProvider>
    </BrowserRouter>
  </StrictMode>,
);
