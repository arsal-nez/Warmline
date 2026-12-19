import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { configureAmplify, isConfigured } from "./amplify.js";
import { AuthProvider } from "./auth.js";
import "./styles.css";

configureAmplify();

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <AuthProvider configured={isConfigured()}>
        <App />
      </AuthProvider>
    </StrictMode>,
  );
}

// Offline shell.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* ignore registration failures in dev */
    });
  });
}
