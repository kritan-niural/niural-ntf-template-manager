import { createContext, useContext, useEffect, useState } from "react";
import type { EnvInfo } from "@/api/types";
import { api } from "@/api/client";

interface EnvCtx {
  envs: EnvInfo[];
  loading: boolean;
  error: string | null;
  selected: string;
  setSelected: (id: string) => void;
  isReadOnly: (envId: string) => boolean;
}

const Ctx = createContext<EnvCtx | null>(null);

export function EnvProvider({ children }: { children: React.ReactNode }) {
  const [envs, setEnvs] = useState<EnvInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("dev");

  useEffect(() => {
    api
      .listEnvs()
      .then((list) => {
        setEnvs(list);
        if (list.length && !list.find((e) => e.id === selected)) {
          setSelected(list[0].id);
        }
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isReadOnly = (envId: string) =>
    !!envs.find((e) => e.id === envId)?.read_only;

  return (
    <Ctx.Provider value={{ envs, loading, error, selected, setSelected, isReadOnly }}>
      {children}
    </Ctx.Provider>
  );
}

export function useEnv() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useEnv outside provider");
  return ctx;
}
