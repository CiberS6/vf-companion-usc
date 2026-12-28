import "@fontsource-variable/saira";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./components/App.tsx";
import { applyTheme, readTheme } from "./lib/theme.ts";

applyTheme(readTheme());

// Só na versão publicada: em desenvolvimento a cópia guardada esconderia as alterações.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("load", () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.error); });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
