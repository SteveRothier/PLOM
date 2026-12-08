import type { ReactNode } from "react";
import { Navigate, Outlet, createBrowserRouter } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../providers/AuthProvider";
import { SetupScreen, Splash } from "../../components/layout/Chrome";
import { AuthPage } from "../../features/auth/AuthPage";
import { DocumentPage } from "../../features/documents/DocumentPage";
import { HomePage } from "../../features/documents/HomePage";
import { TrashPage } from "../../features/documents/TrashPage";

function Gate({ children, guest = false }: { children: ReactNode; guest?: boolean }) {
  const { t } = useTranslation();
  const { session, loading, configured } = useAuth();
  if (!configured) return <SetupScreen message={t("app.setup")} />;
  if (loading) return <Splash label="PLOM" />;
  if (guest) return session ? <Navigate to="/" replace /> : children;
  return session ? children : <Navigate to="/connexion" replace />;
}

function Protected() {
  return (
    <Gate>
      <Outlet />
    </Gate>
  );
}

function Guest() {
  return (
    <Gate guest>
      <AuthPage />
    </Gate>
  );
}

export const router = createBrowserRouter([
  { path: "/connexion", element: <Guest /> },
  {
    element: <Protected />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/corbeille", element: <TrashPage /> },
      { path: "/d/:documentId", element: <DocumentPage /> },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
