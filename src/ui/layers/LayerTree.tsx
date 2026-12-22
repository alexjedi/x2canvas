import { useMemo } from "react";
import { nodes, structure } from "../../doc/store";
import { clearDrop, editor, select } from "../../editor/state";
import { Section } from "../controls/Section";
import { VirtualRows } from "../controls/VirtualRows";
import { EditorMenu } from "../EditorMenu";
import { useFrame } from "../hooks";
import { LayerRow, ROW_HEIGHT } from "./LayerRow";

interface Entry {
  id: string;
  depth: number;
}

function flatten(pageId: string): Entry[] {
  const rows: Entry[] = [];
  const walk = (parentId: string, depth: number) => {
    const children = nodes.get(parentId)?.children ?? [];
    for (let i = children.length - 1; i >= 0; i--) {
      rows.push({ id: children[i], depth });
      if (editor.expanded.has(children[i])) walk(children[i], depth + 1);
    }
  };
  walk(pageId, 0);
  return rows;
}

export function LayerTree() {
  const page = useFrame(() => editor.page);
  const version = useFrame(() => structure.version + editor.tree);
  const first = useFrame(() => editor.selection[0] ?? "");
  const rows = useMemo(() => flatten(page), [page, version]);

  function selectRange(id: string) {
    const anchor = editor.selected.has(editor.anchor) ? editor.anchor : editor.selection[editor.selection.length - 1];
    const from = rows.findIndex((row) => row.id === anchor);
    const to = rows.findIndex((row) => row.id === id);
    if (from < 0 || to < 0) return false;
    const step = to < from ? -1 : 1;
    const ids: string[] = [];
    for (let index = from; index !== to + step; index += step) ids.push(rows[index].id);
    select(ids);
    return true;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" onClick={() => select([])} onDragEnd={clearDrop}>
      <Section title="Layers" />
      <EditorMenu className="flex min-h-0 flex-1 flex-col">
        <VirtualRows
          count={rows.length}
          rowHeight={ROW_HEIGHT}
          revealKey={first}
          indexOf={(id) => rows.findIndex((row) => row.id === id)}
          className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 [scrollbar-color:var(--color-field-3)_transparent] [scrollbar-width:thin]"
          empty={<p className="px-1 py-1 text-tx-4">Press F to draw a frame</p>}
        >
          {(index) => <LayerRow key={rows[index].id} id={rows[index].id} depth={rows[index].depth} onRange={selectRange} />}
        </VirtualRows>
      </EditorMenu>
    </div>
  );
}
