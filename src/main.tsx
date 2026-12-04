/* Entry point: mounts the app. */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../css/styles.css";
import { App } from "./App.tsx";
import { LocalStorageRepository } from "./storage/localStorage.ts";

/* The only place that picks where user data is kept. */
const repo = new LocalStorageRepository();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App repo={repo} />
  </StrictMode>
);
