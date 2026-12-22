import { House } from "lucide-react";
import { useEffect, useState } from "react";
import { projectId } from "../../route";
import { workspace } from "../../workspace";
import { changedName } from "../../workspace/names";
import { session } from "../../workspace/session";
import { IconButton } from "../controls/IconButton";
import { InlineName } from "./InlineName";

export function ProjectHeader() {
  const [name, setName] = useState("");

  useEffect(() => {
    void workspace.getProject(projectId).then((project) => project && setName(project.name));
  }, []);

  function rename(next: string) {
    const changed = changedName(next, name);
    if (!changed) return;
    setName(changed);
    void workspace.updateProject(projectId, { name: changed });
  }

  return (
    <div className="flex h-10 shrink-0 items-center gap-1 px-2 pt-2">
      {session.role === "owner" ? (
        <>
          <IconButton tip="All projects" onClick={() => location.assign("/")}>
            <House size={15} />
          </IconButton>
          <InlineName name={name} onRename={rename} className="text-tx" framed />
        </>
      ) : (
        <span className="min-w-0 flex-1 truncate px-2 text-tx">{name}</span>
      )}
    </div>
  );
}
