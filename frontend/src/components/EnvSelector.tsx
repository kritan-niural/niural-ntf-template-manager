import { useEnv } from "@/state/env";

export function EnvSelector() {
  const { envs, selected, setSelected, loading, error } = useEnv();
  if (loading) return <span className="text-sm text-gray-500">loading envs…</span>;
  if (error) return <span className="text-sm text-red-600">env error: {error}</span>;
  return (
    <div className="inline-flex rounded-md border border-gray-300 bg-white p-0.5 shadow-sm">
      {envs.map((e) => {
        const active = selected === e.id;
        return (
          <button
            key={e.id}
            onClick={() => setSelected(e.id)}
            className={`px-3 py-1 text-sm rounded inline-flex items-center gap-1 ${
              active ? (e.read_only ? "bg-red-600 text-white" : "bg-indigo-600 text-white") : "text-gray-700 hover:bg-gray-100"
            }`}
            title={`${e.table}${e.read_only ? " (read-only)" : ""}`}
          >
            {e.id}
            {e.read_only && <span aria-label="read-only">🔒</span>}
          </button>
        );
      })}
    </div>
  );
}
