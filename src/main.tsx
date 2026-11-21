import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installGroups } from "./doc/groups";
import { startPersistence } from "./doc/persist";
import { roomId, watchRoom } from "./doc/room";
import { onCommit } from "./doc/store";
import { sanitize } from "./editor/state";
import { App } from "./ui/App";
import "./styles.css";

installGroups();

startPersistence().then(() => {
  if (import.meta.env.VITE_X2_GATEWAY && !roomId) {
    void import("./sync/share").then((share) => share.openOwnRoom());
    return;
  }
  sanitize();
  onCommit(sanitize);
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  watchRoom();
  if (import.meta.env.VITE_X2_GATEWAY && roomId) void import("./sync/start").then((sync) => sync.startSync(import.meta.env.VITE_X2_GATEWAY));
});
