import { nodes } from "../../doc/store";
import { editor } from "../../editor/state";
import type { SceneNode } from "../../doc/types";
import { useFrame, useSelectionEvery } from "../hooks";
import { AppearanceSection } from "./AppearanceSection";
import { AutoLayoutSection } from "./AutoLayoutSection";
import { ExportSection } from "./ExportSection";
import { FillSection } from "./FillSection";
import { FrameSection } from "./FrameSection";
import { ImageSection } from "./ImageSection";
import { LayoutSection } from "./LayoutSection";
import { PageSection } from "./PageSection";
import { PointSection } from "./PointSection";
import { PositionSection } from "./PositionSection";
import { ScaleSection } from "./ScaleSection";
import { StrokeSection } from "./StrokeSection";
import { TextSection } from "./TextSection";

const isPaintable = (node: SceneNode) => node.kind !== "group";
const isImage = (node: SceneNode) => node.kind === "image";
const isText = (node: SceneNode) => node.kind === "text";

export function DesignPanel() {
  const count = useFrame(() => editor.selection.length);
  const tool = useFrame(() => editor.tool);
  const paintable = useSelectionEvery(isPaintable);
  const images = useSelectionEvery(isImage);
  const texts = useSelectionEvery(isText);
  const points = useFrame(() => nodes.get(editor.editing)?.kind === "vector");

  return (
    <aside className="flex w-[248px] shrink-0 flex-col overflow-y-auto rounded-2xl bg-panel pb-4 [scrollbar-color:var(--color-field-3)_transparent] [scrollbar-width:thin]">
      {tool === "frame" ? (
        <FrameSection />
      ) : count === 0 ? (
        <>
          <PageSection />
          {import.meta.env.VITE_X2_GATEWAY && (
            <a href="https://algox2.com" target="_blank" rel="noreferrer" className="mt-auto px-4 pt-4 text-center text-[11px] text-tx-3 transition-colors hover:text-tx-2">
              Powered by AlgoX2
            </a>
          )}
        </>
      ) : (
        <>
          {tool === "scale" && <ScaleSection />}
          {points && <PointSection />}
          <PositionSection />
          <LayoutSection />
          <AutoLayoutSection />
          <AppearanceSection />
          {texts && <TextSection />}
          {images && <ImageSection />}
          {paintable && <FillSection />}
          {paintable && <StrokeSection />}
          <ExportSection />
        </>
      )}
    </aside>
  );
}
