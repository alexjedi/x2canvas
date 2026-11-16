import { lazy, Suspense, useState } from "react";
import { roomId } from "../../doc/room";
import { Segmented } from "../controls/Segmented";
import { LayerTree } from "./LayerTree";
import { PagesList } from "./PagesList";

type Tab = "layers" | "history";

const HistoryPanel = import.meta.env.VITE_X2_GATEWAY ? lazy(() => import("../history/HistoryPanel")) : null;

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "layers", label: "Layers" },
  { value: "history", label: "History" },
];

export function LayersPanel() {
  const [tab, setTab] = useState<Tab>("layers");
  const history = HistoryPanel && roomId && tab === "history";

  return (
    <aside className="flex w-[248px] shrink-0 flex-col overflow-hidden rounded-2xl bg-panel">
      {HistoryPanel && roomId && <Segmented value={tab} options={TABS} onChange={setTab} className="mx-3 mt-3 shrink-0" />}
      {history ? (
        <Suspense>
          <HistoryPanel />
        </Suspense>
      ) : (
        <>
          <PagesList />
          <LayerTree />
        </>
      )}
    </aside>
  );
}
