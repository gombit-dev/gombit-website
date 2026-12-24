import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { AppProviders } from "./app/providers";
import { AppRoutes } from "./app/router";

const root = document.querySelector("#root");
if (!(root instanceof HTMLElement)) {
  throw new Error("missing #root");
}

const app = (
  <StrictMode>
    <AppProviders>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>
);

// Production builds prerender every public page (scripts/prerender.mjs), but the
// server answers the client-only routes (/login, /app) with the landing page's
// document. Hydrate only when the prerendered route matches the current path;
// otherwise the markup is for a different page, so replace it with a fresh client
// render (also the `gombit dev` path, where #root is empty).
if (root.getAttribute("data-prerender") === (window.location.pathname.replace(/\/+$/, "") || "/")) {
  hydrateRoot(root, app);
} else {
  root.textContent = "";
  createRoot(root).render(app);
}
