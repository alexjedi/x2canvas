import { useCallback, useEffect, useState } from "react";
import { workspace } from "../../workspace";
import type { Folder, Project } from "../../workspace/types";

export const TRASH = "trash:";

export interface Library {
  folders: Folder[];
  projects: Project[];
}

export type Run = (change: Promise<unknown>) => void;

export function useLibrary(): { library: Library | null; locked: boolean; run: Run; reload: () => void } {
  const [library, setLibrary] = useState<Library | null>(null);
  const [locked, setLocked] = useState(false);
  const reload = useCallback(
    () =>
      void workspace.list().then(
        (next) => {
          setLibrary(next);
          setLocked(false);
        },
        () => setLocked(true),
      ),
    [],
  );
  const run = useCallback((change: Promise<unknown>) => void change.then(reload, reload), [reload]);

  useEffect(reload, [reload]);

  return { library, locked, run, reload };
}
