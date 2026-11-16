import { createId } from "../doc/create";
import { applyRemote } from "../doc/store";
import type { SceneNode } from "../doc/types";

export const session = createId();

let applying = false;

export const isApplying = () => applying;

export function applyChange(set: SceneNode[], del: string[]) {
  if (set.length === 0 && del.length === 0) return;
  applying = true;
  try {
    applyRemote(set, del);
  } finally {
    applying = false;
  }
}
