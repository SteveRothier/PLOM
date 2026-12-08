import type { ReactNode } from "react";
import { Navigate, Outlet, createBrowserRouter } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../providers/AuthProvider";
import { SetupScreen, Splash } from "../../components/layout/Chrome";
import { DocumentPage } from "../../features/documents/DocumentPage";
import { HomePage } from "../../features/documents/HomePage";
import { TrashPage } from "../../features/documents/TrashPage";
import { TemplatePage } from "../../features/templates/TemplatePage";

function Gate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { session, loading, configured, failed } = useAuth();
  if (!configured) return <SetupScreen message={t("app.setup")} />;
  if (loading) return <Splash label={t("app.loading")} />;
  if (!session || failed) return <SetupScreen message={t("app.enterError")} />;
  return children;
}

function Protected() {
  return (
    <Gate>
      <Outlet />
    </Gate>
  );
}

export const router = createBrowserRouter([
  { path: "/connexion", element: <Navigate to="/" replace /> },
  {
    element: <Protected />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/corbeille", element: <TrashPage /> },
      { path: "/d/:documentId", element: <DocumentPage /> },
      { path: "/m/:templateId", element: <TemplatePage /> },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
