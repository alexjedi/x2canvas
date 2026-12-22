import { Plus } from "lucide-react";
import { useMemo } from "react";
import { projectPath } from "../../route";
import { workspace } from "../../workspace";
import { TOP } from "../../workspace/types";
import { Button } from "../controls/Button";
import { VirtualRows } from "../controls/VirtualRows";
import { ProjectRow, ROW_HEIGHT } from "./ProjectRow";
import { TRASH, type Library, type Run } from "./useLibrary";

export function ProjectList({ library, current, run }: { library: Library; current: string; run: Run }) {
  const trash = current === TRASH;
  const projects = useMemo(
    () =>
      library.projects
        .filter((project) => (trash ? project.trashed : !project.trashed && (current === TOP || project.folder === current)))
        .sort((a, b) => b.updated - a.updated),
    [library, current, trash],
  );
  const title = trash ? "Trash" : current === TOP ? "All projects" : (library.folders.find((folder) => folder.id === current)?.name ?? "");

  function create() {
    void workspace.createProject(current, "Untitled").then((project) => location.assign(projectPath(project.id)));
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-panel">
      <header className="flex h-14 shrink-0 items-center justify-between pr-3 pl-5">
        <h1 className="truncate text-tx">{title}</h1>
        {!trash && (
          <Button variant="solid" onClick={create}>
            <Plus size={14} />
            New project
          </Button>
        )}
      </header>
      <VirtualRows
        count={projects.length}
        rowHeight={ROW_HEIGHT}
        className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 [scrollbar-color:var(--color-field-3)_transparent] [scrollbar-width:thin]"
        empty={<p className="px-2 py-1 text-tx-4">{trash ? "Trash is empty" : "No projects here yet"}</p>}
      >
        {(index) => <ProjectRow key={projects[index].id} project={projects[index]} run={run} />}
      </VirtualRows>
    </main>
  );
}
