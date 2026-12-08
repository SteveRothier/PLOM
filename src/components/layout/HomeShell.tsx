import type { ReactNode } from "react";
import { Logo } from "./Chrome";

type Props = {
  search?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
};

export function HomeShell({ search, actions, children }: Props) {
  return (
    <div className="min-h-svh bg-paper">
      <header className="sticky top-0 z-10 border-b border-line/80 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-5 py-4">
          <Logo />
          <div className="ml-auto flex items-center gap-2">
            {actions}
          </div>
        </div>
        {search ? <div className="mx-auto max-w-5xl px-5 pb-4">{search}</div> : null}
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8">
        {children}
      </main>
    </div>
  );
}
