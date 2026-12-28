import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app";

const initialTheme =
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";

createRoot(document.getElementById("root")!).render(
  <BrowserRouter useTransitions={false}>
    <App initialTheme={initialTheme} />
  </BrowserRouter>,
);
