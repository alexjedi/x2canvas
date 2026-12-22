import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { nodes } from "../../doc/store";
import { ROOT } from "../../doc/types";
import { createPage } from "../../editor/actions";
import { prefs, setPref } from "../../editor/prefs";
import { session } from "../../workspace/session";
import { IconButton } from "../controls/IconButton";
import { ResizeHandle } from "../controls/ResizeHandle";
import { Section } from "../controls/Section";
import { useNodeVersion } from "../hooks";
import { PageRow } from "./PageRow";

const AUTO_HEIGHT = 160;
const MIN_HEIGHT = 28;
const MAX_HEIGHT = 480;

export function PagesList() {
  useNodeVersion(ROOT);
  const list = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(prefs.pagesHeight);

  function commit(next: number) {
    setHeight(next);
    setPref("pagesHeight", next);
  }
  const pages = nodes.get(ROOT)?.children ?? [];

  return (
    <>
      <Section
        title="Pages"
        action={
          session.role !== "view" && (
            <IconButton tip="Add page" className="-mr-1 size-6" onClick={createPage}>
              <Plus size={13} />
            </IconButton>
          )
        }
      >
        <div ref={list} style={height ? { height } : { maxHeight: AUTO_HEIGHT }} className="flex flex-col overflow-y-auto [scrollbar-width:thin]">
          {pages.map((id) => (
            <PageRow key={id} id={id} removable={pages.length > 1 && session.role !== "view"} movable={pages.length > 1 && session.role !== "view"} />
          ))}
        </div>
      </Section>
      <ResizeHandle
        axis="y"
        label="Resize pages"
        min={MIN_HEIGHT}
        max={MAX_HEIGHT}
        read={() => list.current?.offsetHeight ?? height}
        onDrag={(next) => {
          if (!list.current) return;
          list.current.style.maxHeight = "none";
          list.current.style.height = `${next}px`;
        }}
        onCommit={commit}
        onReset={() => commit(0)}
        className="-mb-2 h-2"
      />
    </>
  );
}
