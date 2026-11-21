import { lazy, Suspense, useState } from "react";
import { roomId } from "../../doc/room";
import { Segmented } from "../controls/Segmented";
import { MenuPanel } from "../menu/MenuPanel";
import { LayerTree } from "./LayerTree";
import { PagesList } from "./PagesList";

type Tab = "layers" | "history" | "menu";

const HistoryPanel = import.meta.env.VITE_X2_GATEWAY ? lazy(() => import("../history/HistoryPanel")) : null;

const LAYERS: { value: Tab; label: string } = { value: "layers", label: "Layers" };
const HISTORY: { value: Tab; label: string } = { value: "history", label: "History" };
const MENU: { value: Tab; label: string } = { value: "menu", label: "Menu" };
const TABS = HistoryPanel && roomId ? [LAYERS, HISTORY, MENU] : [LAYERS, MENU];

export function LayersPanel() {
  const [tab, setTab] = useState<Tab>("layers");

  return (
    <aside className="flex w-[248px] shrink-0 flex-col overflow-hidden rounded-2xl bg-panel">
      <Segmented value={tab} options={TABS} onChange={setTab} className="mx-3 mt-3 shrink-0" />
      {tab === "menu" ? (
        <MenuPanel />
      ) : HistoryPanel && tab === "history" ? (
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
