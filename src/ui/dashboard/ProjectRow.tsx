import { File, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { projectPath } from "../../route";
import { workspace } from "../../workspace";
import { changedName } from "../../workspace/names";
import type { Project } from "../../workspace/types";
import { ConfirmDialog } from "../ConfirmDialog";
import { cx, tabular } from "../controls/cx";
import { InlineName } from "../layers/InlineName";
import { LayerToggle } from "../layers/LayerToggle";
import { endDrag, startDrag } from "./drag";
import type { Run } from "./useLibrary";

export const ROW_HEIGHT = 36;

const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function ProjectRow({ project, run }: { project: Project; run: Run }) {
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);

  function rename(next: string) {
    const changed = changedName(next, project.name);
    if (changed) run(workspace.updateProject(project.id, { name: changed }));
  }

  return (
    <>
      <div
        draggable={!project.trashed && !renaming}
        onClick={() => !project.trashed && !renaming && location.assign(projectPath(project.id))}
        onDragStart={(event) => startDrag(event, { kind: "project", id: project.id })}
        onDragEnd={endDrag}
        className="group flex h-9 shrink-0 cursor-default items-center gap-2 rounded-md px-2 text-tx-2 hover:bg-field hover:text-tx"
      >
        <span className="shrink-0 text-tx-3">
          <File size={13} />
        </span>
        <InlineName name={project.name} onRename={rename} renaming={renaming} onEnd={() => setRenaming(false)} />
        {project.trashed ? (
          <>
            <LayerToggle label="Restore" pinned={false} onToggle={() => run(workspace.updateProject(project.id, { trashed: false }))}>
              <RotateCcw size={12} />
            </LayerToggle>
            <LayerToggle label="Delete forever" pinned={false} onToggle={() => setConfirming(true)}>
              <Trash2 size={12} />
            </LayerToggle>
          </>
        ) : (
          <>
            <LayerToggle label="Rename" pinned={false} onToggle={() => setRenaming(true)}>
              <Pencil size={12} />
            </LayerToggle>
            <LayerToggle label="Move to Trash" pinned={false} onToggle={() => run(workspace.updateProject(project.id, { trashed: true }))}>
              <Trash2 size={12} />
            </LayerToggle>
          </>
        )}
        <span className={cx(tabular, "w-24 shrink-0 text-right text-tx-3")}>{day.format(project.updated)}</span>
      </div>
      {confirming && (
        <ConfirmDialog
          open
          title={`Delete ${project.name} forever?`}
          message="The project and its images will be removed from this browser. This cannot be undone."
          action="Delete forever"
          onConfirm={() => run(workspace.removeProject(project.id))}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
