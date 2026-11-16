const syncEnabled: boolean = !!import.meta.env.VITE_X2_GATEWAY;

export const roomId = syncEnabled
  ? decodeURIComponent(location.hash.slice(1))
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
  : "";

export const roomDatabase = (id: string) => (id ? `canvas-room-${id}` : "canvas");

export const databaseName = roomDatabase(roomId);

export function watchRoom() {
  if (syncEnabled) window.addEventListener("hashchange", () => location.reload());
}
