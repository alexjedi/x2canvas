import type { ReactNode } from "react";
import { editor, setPointTool, type PointTool } from "../editor/state";
import { IconButton } from "./controls/IconButton";
import { useFrame } from "./hooks";

export function PointToolButton({ tool, tip, children }: { tool: PointTool; tip: string; children: ReactNode }) {
  const active = useFrame(() => editor.tool === "move" && editor.pointTool === tool);
  return (
    <IconButton tip={tip} active={active} onClick={() => setPointTool(tool)}>
      {children}
    </IconButton>
  );
}
