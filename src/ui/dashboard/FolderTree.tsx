import { Layers, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { workspace } from "../../workspace";
import { TOP, type Folder } from "../../workspace/types";
import { IconButton } from "../controls/IconButton";
import { ResizablePanel } from "../controls/ResizablePanel";
import { Section } from "../controls/Section";
import { FolderRow } from "./FolderRow";
import type { DropZone } from "./drag";
import { PlaceRow } from "./PlaceRow";
import { TRASH, type Run } from "./useLibrary";

interface Entry {
  folder: Folder;
  depth: number;
  hasChildren: boolean;
}

function flatten(folders: Folder[], expanded: ReadonlySet<string>): Entry[] {
  const byParent = new Map<string, Folder[]>();
  for (const folder of folders) {
    const siblings = byParent.get(folder.parent);
    if (siblings) siblings.push(folder);
    else byParent.set(folder.parent, [folder]);
  }
  const rows: Entry[] = [];
  const walk = (parent: string, depth: number) => {
    const children = byParent.get(parent);
    if (!children) return;
    children.sort((a, b) => a.position - b.position);
    for (const folder of children) {
      rows.push({ folder, depth, hasChildren: byParent.has(folder.id) });
      if (expanded.has(folder.id)) walk(folder.id, depth + 1);
    }
  };
  walk(TOP, 0);
  return rows;
}

interface FolderTreeProps {
  folders: Folder[];
  current: string;
  onOpen: (id: string) => void;
  run: Run;
}

export function FolderTree({ folders, current, onOpen, run }: FolderTreeProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const rows = useMemo(() => flatten(folders, expanded), [folders, expanded]);
  const parents = useMemo(() => new Map(folders.map((folder) => [folder.id, folder.parent])), [folders]);

  function contains(ancestor: string, id: string) {
    for (let at = parents.get(id); at; at = parents.get(at)) if (at === ancestor) return true;
    return false;
  }

  function place(id: string, target: Folder, zone: DropZone) {
    const siblings = folders.filter((folder) => folder.parent === target.parent && folder.id !== id).sort((a, b) => a.position - b.position);
    const at = siblings.indexOf(target);
    const before = zone === "above" ? siblings[at - 1] : target;
    const after = zone === "above" ? target : siblings[at + 1];
    const position = before && after ? (before.position + after.position) / 2 : before ? before.position + 1 : after.position - 1;
    run(workspace.updateFolder(id, { parent: target.parent, position }));
  }

  function toggle(id: string, open?: boolean) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (open ?? !next.has(id)) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <ResizablePanel>
      <Section title="Library">
        <PlaceRow
          icon={<Layers size={13} />}
          label="All projects"
          active={current === TOP}
          onOpen={() => onOpen(TOP)}
          onDropProject={(item) => run(workspace.updateProject(item.id, { folder: TOP }))}
        />
        <PlaceRow
          icon={<Trash2 size={13} />}
          label="Trash"
          active={current === TRASH}
          onOpen={() => onOpen(TRASH)}
          onDropProject={(item) => run(workspace.updateProject(item.id, { trashed: true }))}
        />
      </Section>
      <Section
        title="Folders"
        action={
          <IconButton tip="New folder" className="-mr-1 size-6" onClick={() => run(workspace.createFolder(TOP, "New folder"))}>
            <Plus size={13} />
          </IconButton>
        }
      >
        <div className="flex min-h-0 flex-col overflow-y-auto [scrollbar-width:thin]">
          {rows.map(({ folder, depth, hasChildren }) => (
            <FolderRow
              key={folder.id}
              folder={folder}
              depth={depth}
              hasChildren={hasChildren}
              expanded={expanded.has(folder.id)}
              active={current === folder.id}
              contains={contains}
              onOpen={() => onOpen(folder.id)}
              onToggle={(open) => toggle(folder.id, open)}
              onPlace={(id, zone) => place(id, folder, zone)}
              run={run}
            />
          ))}
        </div>
      </Section>
    </ResizablePanel>
  );
}
