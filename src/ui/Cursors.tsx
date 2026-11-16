import { MousePointer2 } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { unionBounds } from "../doc/geometry";
import { nodes } from "../doc/store";
import { camera, editor } from "../editor/state";
import { subscribe } from "../frame";
import { onPeerMove, onRoster, peers, roster, trackPointer, type Peer } from "../sync/presence";

interface PeerElements {
  cursor: HTMLDivElement | null;
  outline: HTMLDivElement | null;
}

const elements = new Map<string, PeerElements>();
const lastCamera = { x: 0, y: 0, zoom: 0 };

function slot(id: string): PeerElements {
  let entry = elements.get(id);
  if (!entry) {
    entry = { cursor: null, outline: null };
    elements.set(id, entry);
  }
  return entry;
}

function layout() {
  const moved = lastCamera.x !== camera.x || lastCamera.y !== camera.y || lastCamera.zoom !== camera.zoom;
  lastCamera.x = camera.x;
  lastCamera.y = camera.y;
  lastCamera.zoom = camera.zoom;
  for (const [id, entry] of elements) {
    const peer = peers.get(id);
    if (!peer) {
      elements.delete(id);
      continue;
    }
    const here = peer.page === editor.page;
    if (entry.cursor) {
      entry.cursor.style.display = here && peer.visible ? "" : "none";
      entry.cursor.style.transition = moved ? "none" : "transform 80ms linear";
      entry.cursor.style.transform = `translate(${peer.x * camera.zoom + camera.x}px, ${peer.y * camera.zoom + camera.y}px)`;
    }
    if (entry.outline) {
      const bounds = here ? unionBounds(peer.selection.filter((node) => nodes.has(node))) : null;
      entry.outline.style.display = bounds ? "" : "none";
      if (bounds) {
        entry.outline.style.transform = `translate(${bounds.x * camera.zoom + camera.x}px, ${bounds.y * camera.zoom + camera.y}px)`;
        entry.outline.style.width = `${bounds.width * camera.zoom}px`;
        entry.outline.style.height = `${bounds.height * camera.zoom}px`;
      }
    }
  }
}

function PeerCursor({ peer }: { peer: Peer }) {
  return (
    <>
      <div
        ref={(element) => {
          slot(peer.id).outline = element;
        }}
        style={{ borderColor: peer.color, display: "none" }}
        className="absolute top-0 left-0 border"
      />
      <div
        ref={(element) => {
          slot(peer.id).cursor = element;
        }}
        style={{ display: "none" }}
        className="absolute top-0 left-0 will-change-transform"
      >
        <MousePointer2 size={16} fill={peer.color} color={peer.color} />
        <span style={{ background: peer.color }} className="absolute top-4 left-3 rounded-md px-1.5 py-0.5 text-[11px] whitespace-nowrap text-white">
          {peer.name}
        </span>
      </div>
    </>
  );
}

export default function Cursors() {
  const host = useRef<HTMLDivElement>(null);
  useSyncExternalStore(onRoster, () => roster.version);

  useEffect(() => {
    if (!host.current) return;
    let scheduled = false;
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        layout();
      });
    };
    const stops = [trackPointer(host.current), onPeerMove(schedule), onRoster(schedule), subscribe(layout)];
    return () => stops.forEach((stop) => stop());
  }, []);

  return (
    <div ref={host} className="pointer-events-none absolute inset-0 overflow-hidden">
      {[...peers.values()].map((peer) => (
        <PeerCursor key={peer.id} peer={peer} />
      ))}
    </div>
  );
}
