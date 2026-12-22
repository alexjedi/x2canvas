import { projectDatabase } from "../doc/idb";
import { copyDocument } from "../doc/persist";
import { roomId } from "../doc/room";
import { projectPath } from "../route";
import { workspace } from "../workspace";
import { TOP } from "../workspace/types";

const copyLink = (id: string) => navigator.clipboard.writeText(`${location.origin}${projectPath(id)}`).catch(() => undefined);

export async function forkRoom() {
  const source = await workspace.getProject(roomId);
  const fork = await workspace.createProject(source?.folder ?? TOP, `${source?.name ?? "Untitled"} copy`);
  void copyLink(fork.id);
  await copyDocument(projectDatabase(fork.id));
  location.assign(projectPath(fork.id));
}

export function shareDocument() {
  void copyLink(roomId);
}
