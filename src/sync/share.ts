import { createId } from "../doc/create";
import { copyDocument } from "../doc/persist";
import { roomDatabase, roomId } from "../doc/room";

const roomLink = (id: string) => `${location.origin}${location.pathname}#${id}`;

const copyLink = (id: string) => navigator.clipboard.writeText(roomLink(id)).catch(() => undefined);

export async function forkRoom() {
  const id = createId() + createId();
  void copyLink(id);
  await copyDocument(roomDatabase(id));
  location.hash = id;
}

export function shareDocument() {
  if (roomId) void copyLink(roomId);
  else void forkRoom();
}

export function leaveRoom() {
  location.hash = "";
}
