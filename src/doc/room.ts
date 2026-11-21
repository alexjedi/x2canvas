import { createId } from "./create";

const KEY = "canvas:room";

export const syncEnabled: boolean = !!import.meta.env.VITE_X2_GATEWAY;

const clean = (value: string) => value.toLowerCase().replace(/[^a-z0-9_-]/g, "");

function remembered(): string {
  try {
    return clean(localStorage.getItem(KEY) ?? "");
  } catch {
    return "";
  }
}

const linked = syncEnabled ? clean(decodeURIComponent(location.hash.slice(1))) : "";

export const ownRoom = syncEnabled ? remembered() : "";

export const roomId = linked || ownRoom;

if (roomId && !linked) history.replaceState(null, "", `#${roomId}`);

export const roomDatabase = (id: string) => (id ? `canvas-room-${id}` : "canvas");

export const databaseName = roomDatabase(roomId);

export const newRoomId = () => createId() + createId();

export function rememberRoom(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {}
}

export function watchRoom() {
  if (syncEnabled) window.addEventListener("hashchange", () => location.reload());
}
