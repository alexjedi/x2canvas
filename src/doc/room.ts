import { projectId } from "../route";
import { createId } from "./id";

const KEY = "canvas:room";

export const syncEnabled: boolean = !!import.meta.env.VITE_X2_GATEWAY;

export const roomId = syncEnabled ? projectId : "";

export const newRoomId = () => createId() + createId();

export function rememberedRoom(): string {
  try {
    return (localStorage.getItem(KEY) ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
  } catch {
    return "";
  }
}
