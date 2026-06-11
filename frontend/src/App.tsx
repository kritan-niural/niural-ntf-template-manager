import { useState } from "react";
import { EnvProvider } from "@/state/env";
import { EnvSelector } from "@/components/EnvSelector";
import { BrowsePage } from "@/pages/BrowsePage";
import { MigratePage } from "@/pages/MigratePage";

type Tab = "browse" | "migrate";

export default function App() {
  const [tab, setTab] = useState<Tab>("browse");
  return (
    <EnvProvider>
      <div className="min-h-screen bg-gray-50 text-gray-900">
        <header className="border-b border-gray-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3">
            <div className="flex items-center gap-6">
              <h1 className="text-lg font-semibold">NTF Email Template Manager</h1>
              <nav className="flex gap-1 rounded-md bg-gray-100 p-0.5">
                <TabBtn active={tab === "browse"} onClick={() => setTab("browse")}>
                  Browse
                </TabBtn>
                <TabBtn active={tab === "migrate"} onClick={() => setTab("migrate")}>
                  Migrate
                </TabBtn>
              </nav>
            </div>
            {tab === "browse" && <EnvSelector />}
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-6">
          {tab === "browse" ? <BrowsePage /> : <MigratePage />}
        </main>
      </div>
    </EnvProvider>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1 text-sm rounded ${
        active ? "bg-white shadow text-gray-900" : "text-gray-600 hover:text-gray-900"
      }`}
    >
      {children}
    </button>
  );
}
