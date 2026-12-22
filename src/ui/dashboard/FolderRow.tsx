import { ChevronDown, ChevronRight, Folder as FolderIcon, FolderPlus, Trash2 } from "lucide-react";
import { workspace } from "../../workspace";
import { changedName } from "../../workspace/names";
import type { Folder } from "../../workspace/types";
import { cx } from "../controls/cx";
import { DropLine } from "../controls/DropLine";
import { InlineName } from "../layers/InlineName";
import { LayerToggle } from "../layers/LayerToggle";
import { endDrag, startDrag, useDropTarget, type Dragged, type DropZone } from "./drag";
import type { Run } from "./useLibrary";

const INDENT = 14;

interface FolderRowProps {
  folder: Folder;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
  active: boolean;
  contains: (ancestor: string, id: string) => boolean;
  onOpen: () => void;
  onToggle: (open?: boolean) => void;
  onPlace: (id: string, zone: DropZone) => void;
  run: Run;
}

export function FolderRow({ folder, depth, hasChildren, expanded, active, contains, onOpen, onToggle, onPlace, run }: FolderRowProps) {
  const accepts = (item: Dragged) => item.kind === "project" || (item.id !== folder.id && !contains(item.id, folder.id));
  const drop = useDropTarget(
    accepts,
    (item, zone) => {
      if (item.kind === "project") return run(workspace.updateProject(item.id, { folder: folder.id }));
      if (zone !== "inside") return onPlace(item.id, zone);
      onToggle(true);
      run(workspace.updateFolder(item.id, { parent: folder.id }));
    },
    (item) => item.kind === "folder",
  );

  function rename(next: string) {
    const changed = changedName(next, folder.name);
    if (changed) run(workspace.updateFolder(folder.id, { name: changed }));
  }

  function addChild() {
    onToggle(true);
    run(workspace.createFolder(folder.id, "New folder"));
  }

  return (
    <div
      draggable
      onClick={onOpen}
      onDragStart={(event) => startDrag(event, { kind: "folder", id: folder.id })}
      onDragEnd={endDrag}
      {...drop.handlers}
      style={{ paddingLeft: depth * INDENT + 4 }}
      className={cx(
        "group relative flex h-7 shrink-0 cursor-default items-center gap-1 rounded-md pr-1",
        active ? "bg-field-2 text-tx" : "text-tx-2 hover:bg-field",
        drop.zone === "inside" && "ring-[1.5px] ring-bl ring-inset",
      )}
    >
      {(drop.zone === "above" || drop.zone === "below") && <DropLine edge={drop.zone} />}
      <button
        aria-label={expanded ? "Collapse" : "Expand"}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className={cx("flex size-4 shrink-0 items-center justify-center text-tx-3 hover:text-tx", !hasChildren && "invisible")}
      >
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      <span className="shrink-0 text-tx-3">
        <FolderIcon size={13} />
      </span>
      <InlineName name={folder.name} onRename={rename} />
      <LayerToggle label="New folder inside" pinned={false} onToggle={addChild}>
        <FolderPlus size={12} />
      </LayerToggle>
      <LayerToggle label="Delete folder, keep its contents" pinned={false} onToggle={() => run(workspace.removeFolder(folder.id))}>
        <Trash2 size={12} />
      </LayerToggle>
    </div>
  );
}
