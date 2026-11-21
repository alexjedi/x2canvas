import { copyDocument } from "../doc/persist";
import { newRoomId, rememberRoom, roomDatabase, roomId } from "../doc/room";

const roomLink = (id: string) => `${location.origin}${location.pathname}#${id}`;

const copyLink = (id: string) => navigator.clipboard.writeText(roomLink(id)).catch(() => undefined);

export async function forkRoom() {
  const id = newRoomId();
  void copyLink(id);
  await copyDocument(roomDatabase(id));
  location.hash = id;
}

export async function openOwnRoom() {
  const id = newRoomId();
  await copyDocument(roomDatabase(id)).catch(() => undefined);
  rememberRoom(id);
  location.hash = id;
  location.reload();
}

export function shareDocument() {
  if (roomId) void copyLink(roomId);
  else void forkRoom();
}

export function leaveRoom() {
  location.hash = "";
}
