import { Tooltip } from "@base-ui/react/tooltip";
import { Eye } from "lucide-react";
import { useEffect } from "react";
import { access } from "../doc/store";
import { attachShortcuts } from "../editor/shortcuts";
import { editor, toggleChrome } from "../editor/state";
import { IconButton } from "./controls/IconButton";
import { DesignPanel } from "./design/DesignPanel";
import { useFrame } from "./hooks";
import { LayersPanel } from "./layers/LayersPanel";
import { Stage } from "./Stage";
import { StageControls } from "./StageControls";
import { Toolbar } from "./Toolbar";

export function App() {
  useEffect(attachShortcuts, []);
  const chrome = useFrame(() => editor.chrome);
  const locked = useFrame(() => access.locked);

  return (
    <Tooltip.Provider delay={400}>
      <div className="flex h-full gap-2 p-2">
        {chrome && <LayersPanel />}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <Stage />
          {chrome ? (
            <>
              <StageControls />
              {!locked && <Toolbar />}
            </>
          ) : (
            <IconButton tip="Show UI (⌘\)" className="absolute top-3 left-3 bg-panel shadow-pop" onClick={toggleChrome}>
              <Eye size={15} />
            </IconButton>
          )}
        </main>
        {chrome && !locked && <DesignPanel />}
      </div>
    </Tooltip.Provider>
  );
}
