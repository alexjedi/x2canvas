import { lazy, Suspense, useState } from "react";
import { ResizablePanel } from "../controls/ResizablePanel";
import { Segmented } from "../controls/Segmented";
import { MenuPanel } from "../menu/MenuPanel";
import { LayerTree } from "./LayerTree";
import { PagesList } from "./PagesList";
import { ProjectHeader } from "./ProjectHeader";

type Tab = "layers" | "history" | "menu";

const HistoryPanel = import.meta.env.VITE_X2_GATEWAY ? lazy(() => import("../history/HistoryPanel")) : null;

const LAYERS: { value: Tab; label: string } = { value: "layers", label: "Layers" };
const HISTORY: { value: Tab; label: string } = { value: "history", label: "History" };
const MENU: { value: Tab; label: string } = { value: "menu", label: "Menu" };
const TABS = HistoryPanel ? [LAYERS, HISTORY, MENU] : [LAYERS, MENU];

export function LayersPanel() {
  const [tab, setTab] = useState<Tab>("layers");

  return (
    <ResizablePanel>
      <ProjectHeader />
      <Segmented value={tab} options={TABS} onChange={setTab} className="mx-3 mt-2 shrink-0" />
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
    </ResizablePanel>
  );
}
