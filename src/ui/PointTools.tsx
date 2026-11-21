import { PenTool, Plus, Spline } from "lucide-react";
import { nodes } from "../doc/store";
import { editor } from "../editor/state";
import { useFrame } from "./hooks";
import { PointToolButton } from "./PointToolButton";

export function PointTools() {
  const editing = useFrame(() => nodes.get(editor.editing)?.kind === "vector");
  if (!editing) return null;

  return (
    <>
      <span className="mx-1 h-4 w-px bg-field-2" />
      <PointToolButton tool="add" tip="Add point">
        <span className="relative flex">
          <PenTool size={15} />
          <Plus size={9} strokeWidth={3} className="absolute -top-1 -right-1.5" />
        </span>
      </PointToolButton>
      <PointToolButton tool="bend" tip="Bend (hold ⌘)">
        <Spline size={15} />
      </PointToolButton>
    </>
  );
}
