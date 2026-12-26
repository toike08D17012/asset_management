import type { ReactNode } from "react";

interface DashboardLayoutProps {
  children: ReactNode;
  sidebar: ReactNode;
}

export function DashboardLayout({ children, sidebar }: DashboardLayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      <aside className="w-full md:w-64 border-r border-border bg-muted/20 p-4 hidden md:block shrink-0 md:sticky md:top-0 md:h-screen md:overflow-y-auto">
        <div className="font-bold text-xl mb-8 px-4 py-2">Asset Manager</div>
        {sidebar}
      </aside>
      <main className="flex-1 flex flex-col min-w-0 bg-background/50">
        <div className="md:hidden border-b px-4 py-3 flex items-center justify-between bg-card">
           <div className="font-bold">Asset Manager</div>
        </div>
        <div className="md:hidden border-b border-border bg-card/70 p-2">
          {sidebar}
        </div>
        <div className="flex-1 p-3 md:p-8 overflow-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
