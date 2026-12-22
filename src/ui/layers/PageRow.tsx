import { Trash2 } from "lucide-react";
import { useState, type DragEvent } from "react";
import { nodes } from "../../doc/store";
import { deletePage, movePage, renameNode } from "../../editor/actions";
import { editor, setPage } from "../../editor/state";
import { ConfirmDialog } from "../ConfirmDialog";
import { cx } from "../controls/cx";
import { DropLine } from "../controls/DropLine";
import { useFrame, useNodeVersion } from "../hooks";
import { InlineName } from "./InlineName";

export const PAGE_DRAG = "application/x-canvas-page";

type Edge = "above" | "below";

let dragged = "";

export function PageRow({ id, removable, movable }: { id: string; removable: boolean; movable: boolean }) {
  useNodeVersion(id);
  const active = useFrame(() => editor.page === id);
  const [confirming, setConfirming] = useState(false);
  const [edge, setEdge] = useState<Edge | null>(null);
  const page = nodes.get(id);
  if (!page) return null;

  function onDragStart(event: DragEvent) {
    dragged = id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(PAGE_DRAG, id);
  }

  function onDragOver(event: DragEvent) {
    if (!dragged || dragged === id) return;
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const next: Edge = event.clientY < bounds.top + bounds.height / 2 ? "above" : "below";
    if (next !== edge) setEdge(next);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    if (dragged && edge) movePage(dragged, id, edge);
    dragged = "";
    setEdge(null);
  }

  return (
    <>
    <div
      draggable={movable}
      onClick={() => setPage(id)}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={() => setEdge(null)}
      onDrop={onDrop}
      onDragEnd={() => {
        dragged = "";
      }}
      className={cx(
        "group relative flex h-7 shrink-0 cursor-default items-center gap-1 rounded-md px-2",
        active ? "bg-field-2 text-tx" : "text-tx-2 hover:bg-field",
      )}
    >
      {edge && <DropLine edge={edge} />}
      <InlineName name={page.name} onRename={(name) => renameNode(id, name)} />
      {removable && (
        <button
          aria-label="Delete page"
          onClick={(event) => {
            event.stopPropagation();
            setConfirming(true);
          }}
          className="hidden size-5 cursor-pointer items-center justify-center rounded text-tx-3 group-hover:flex hover:text-tx"
        >
          <Trash2 size={12} />
        </button>
      )}
    </div>
      {confirming && (
        <ConfirmDialog
          open
          title={`Delete ${page.name}?`}
          message="The page and all of its layers will be removed. You can bring it back with undo."
          action="Delete page"
          onConfirm={() => deletePage(id)}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
