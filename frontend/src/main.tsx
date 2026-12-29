import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/instrument-serif";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import { loadConfig } from "./lib/api";
import { initAuth, resetAuth } from "./lib/auth";

export async function start() {
  try {
    const config = await loadConfig();
    await initAuth(config);
  } catch {
    // loadConfig marks the connection lost, so the app still shows the N5 message.
    resetAuth();
  }
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
