import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installGroups } from "../doc/groups";
import { projectDatabase } from "../doc/idb";
import { startPersistence } from "../doc/persist";
import { syncEnabled } from "../doc/room";
import { access, onCommit } from "../doc/store";
import { sanitize } from "../editor/state";
import { workspace } from "../workspace";
import { session } from "../workspace/session";
import { TOP } from "../workspace/types";
import { App } from "./App";

const TOUCH_INTERVAL = 60_000;
const JOINED_NAME = "Shared project";

export async function openEditor(project: string) {
  const found = (await workspace.getProject(project)) ?? (syncEnabled ? await workspace.createProject(TOP, JOINED_NAME, project) : undefined);
  if (!found) return location.replace("/");
  session.role = found.role ?? "owner";
  access.locked = session.role === "view";
  installGroups();
  await startPersistence(projectDatabase(project));
  sanitize();
  onCommit(sanitize);
  let touched = 0;
  onCommit(() => {
    const now = Date.now();
    if (now - touched < TOUCH_INTERVAL) return;
    touched = now;
    void workspace.updateProject(project, { updated: now });
  });
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  if (import.meta.env.VITE_X2_GATEWAY) void import("../sync/start").then((sync) => sync.startSync(import.meta.env.VITE_X2_GATEWAY));
}
