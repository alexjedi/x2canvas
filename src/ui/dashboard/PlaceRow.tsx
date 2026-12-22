import type { ReactNode } from "react";
import { cx } from "../controls/cx";
import { useDropTarget, type Dragged } from "./drag";

interface PlaceRowProps {
  icon: ReactNode;
  label: string;
  active: boolean;
  onOpen: () => void;
  onDropProject: (item: Dragged) => void;
}

export function PlaceRow({ icon, label, active, onOpen, onDropProject }: PlaceRowProps) {
  const drop = useDropTarget((item) => item.kind === "project", onDropProject);

  return (
    <div
      onClick={onOpen}
      {...drop.handlers}
      className={cx(
        "flex h-7 shrink-0 cursor-default items-center gap-2 rounded-md px-2",
        active ? "bg-field-2 text-tx" : "text-tx-2 hover:bg-field",
        drop.zone && "ring-[1.5px] ring-bl ring-inset",
      )}
    >
      <span className="shrink-0 text-tx-3">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </div>
  );
}
