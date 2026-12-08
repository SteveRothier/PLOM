import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { AuthProvider } from "./app/providers/AuthProvider";
import { router } from "./app/routes/router";
import "./i18n";
import "./styles/index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Racine introuvable.");

createRoot(root).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
);
