import { createNode, solid } from "./create";
import { insertNodes, loadNodes, nodes } from "./store";
import { ROOT, type LayoutMode, type NodeKind, type SceneNode } from "./types";

type Spec = Partial<SceneNode> & { kind: NodeKind; items?: Spec[] };

const STAGE = "#0f0e0d";
const PANEL = "#181716";
const FIELD = "#222120";
const ACTIVE = "#2f2d2b";
const PILL = "#2a2826";
const TEXT = "#e3dfd6";
const MUTED = "#a8a49c";
const FAINT = "#6f6c66";
const BLUE = "#6a9ff0";
const ORANGE = "#e8843c";
const INK = "#151413";
const PAPER = "#f2f0e5";

const TOOLS = ["V", "K", "F", "R", "O", "P", "T", "H"];
const LAYERS: Array<[string, number, boolean]> = [
  ["Frame 1", 0, false],
  ["Canvas", 1, true],
  ["Logo", 1, false],
  ["Ellipse 1", 1, false],
  ["Rectangle 1", 1, false],
];

const stack = (layout: LayoutMode, name: string, props: Partial<SceneNode>, items: Spec[]): Spec => ({
  kind: "frame",
  name,
  layout,
  fill: null,
  clip: false,
  sizeX: "hug",
  sizeY: "hug",
  ...props,
  items,
});

const label = (text: string, color = TEXT, props: Partial<SceneNode> = {}): Spec => ({
  kind: "text",
  name: text,
  text,
  fontSize: 12,
  fill: solid(color),
  ...props,
});

const heading = (text: string): Spec => label(text.toUpperCase(), FAINT, { name: text, fontSize: 10, letterSpacing: 0.6 });

const listRow = (name: string, active: boolean, indent: number, items: Spec[]): Spec =>
  stack(
    "row",
    name,
    { sizeX: "fill", sizeY: "fixed", height: 28, radius: 6, gap: 6, paddingLeft: 8 + indent, paddingRight: 8, alignCross: "center", fill: active ? solid(ACTIVE) : null },
    items,
  );

const pageRow = (name: string, active: boolean): Spec => listRow(name, active, 0, [label(name, active ? TEXT : MUTED)]);

const layerRow = ([name, depth, active]: [string, number, boolean]): Spec =>
  listRow(name, active, depth * 14, [
    { kind: "rect", name: "Icon", width: 10, height: 10, radius: 2, fill: solid(FAINT) },
    label(name, active ? TEXT : MUTED),
  ]);

const field = (caption: string, value: string): Spec =>
  stack("row", caption, { sizeX: "fill", sizeY: "fixed", height: 28, radius: 6, gap: 8, paddingLeft: 8, paddingRight: 8, alignCross: "center", fill: solid(FIELD) }, [
    label(caption, FAINT, { fontSize: 11 }),
    label(value, TEXT, { fontSize: 11 }),
  ]);

const pair = (name: string, left: Spec, right: Spec): Spec => stack("row", name, { sizeX: "fill", gap: 6 }, [left, right]);

const paintRow = (name: string, color: string, value: string): Spec =>
  stack("row", name, { sizeX: "fill", sizeY: "fixed", height: 28, radius: 6, gap: 8, paddingLeft: 6, paddingRight: 8, alignCross: "center", fill: solid(FIELD) }, [
    { kind: "rect", name: "Swatch", width: 16, height: 16, radius: 4, fill: solid(color) },
    label(value, TEXT, { fontSize: 11 }),
  ]);

const section = (title: string, items: Spec[]): Spec => stack("column", title, { sizeX: "fill", gap: 6, paddingTop: 12 }, [heading(title), ...items]);

const panel = (name: string, items: Spec[]): Spec =>
  stack("column", name, { sizeX: "fixed", sizeY: "fill", width: 248, radius: 16, paddingTop: 4, paddingRight: 12, paddingBottom: 12, paddingLeft: 12, fill: solid(PANEL) }, items);

const toolButton = (key: string, index: number): Spec =>
  stack("row", `Tool ${key}`, { sizeX: "fixed", sizeY: "fixed", width: 32, height: 32, radius: 8, alignMain: "center", alignCross: "center", fill: index === 0 ? solid(BLUE) : null }, [
    label(key, index === 0 ? INK : MUTED, { fontWeight: 600 }),
  ]);

const pill = (name: string, props: Partial<SceneNode>, items: Spec[]): Spec =>
  stack("row", name, { radius: 12, gap: 4, paddingTop: 6, paddingRight: 6, paddingBottom: 6, paddingLeft: 6, alignCross: "center", fill: solid(PILL), ...props }, items);

const logoBlock = (x: number, y: number, width: number, height: number): Spec => ({ kind: "rect", name: "Block", x, y, width, height, radius: 3, fill: solid(INK) });

const artboard: Spec = {
  kind: "frame",
  name: "Frame 1",
  width: 520,
  height: 360,
  fill: solid(PAPER),
  items: [
    { kind: "rect", name: "Rectangle 1", x: 48, y: 56, width: 180, height: 120, radius: 12, fill: solid(BLUE) },
    { kind: "ellipse", name: "Ellipse 1", x: 170, y: 120, width: 120, height: 120, fill: solid(ORANGE) },
    {
      kind: "group",
      name: "Logo",
      x: 360,
      y: 56,
      items: [logoBlock(0, 0, 112, 52), logoBlock(0, 56, 25, 26), logoBlock(0, 86, 54, 26), logoBlock(58, 56, 54, 56)],
    },
    label("Canvas", INK, { x: 48, y: 268, fontSize: 40, fontWeight: 600 }),
    label("A small, fast vector editor.", "#55524c", { x: 48, y: 318, fontSize: 14 }),
  ],
};

const editorFrame: Spec = stack(
  "row",
  "Canvas",
  { sizeX: "fixed", sizeY: "fixed", x: 0, y: 0, width: 1440, height: 900, gap: 8, paddingTop: 8, paddingRight: 8, paddingBottom: 8, paddingLeft: 8, clip: true, fill: solid(STAGE) },
  [
    panel("Layers panel", [
      section("Pages", [pageRow("Page 1", false), pageRow("Demo", true)]),
      section("Layers", LAYERS.map(layerRow)),
    ]),
    stack("column", "Stage", { sizeX: "fill", sizeY: "fill", alignMain: "between", alignCross: "center" }, [
      stack("row", "Stage controls", { sizeX: "fill", alignMain: "end" }, [
        pill("History and zoom", { gap: 12, paddingLeft: 12, paddingRight: 12 }, [label("Undo", MUTED), label("Redo", FAINT), label("100%", TEXT)]),
      ]),
      artboard,
      pill("Toolbar", {}, TOOLS.map(toolButton)),
    ]),
    panel("Design panel", [
      section("Position", [pair("Position fields", field("X", "48"), field("Y", "268")), field("Rotation", "0°")]),
      section("Layout", [pair("Size fields", field("W", "150"), field("H", "48"))]),
      section("Text", [field("Font", "System UI"), pair("Text fields", field("Size", "40"), field("Weight", "600"))]),
      section("Fill", [paintRow("Fill paint", INK, "151413 · 100%")]),
      section("Stroke", [paintRow("Stroke paint", BLUE, "6A9FF0 · 1 px")]),
      section("Export", [
        stack("row", "Export button", { sizeX: "fill", sizeY: "fixed", height: 28, radius: 6, alignMain: "center", alignCross: "center", fill: solid(ACTIVE) }, [label("Export PNG", TEXT, { fontSize: 11 })]),
      ]),
    ]),
  ],
);

function emit(spec: Spec, parent: string, out: SceneNode[]): string {
  const { items = [], ...props } = spec;
  const node = createNode(spec.kind, { ...props, parent });
  out.push(node);
  for (const item of items) node.children.push(emit(item, node.id, out));
  return node.id;
}

export function addDemo() {
  const list: SceneNode[] = [];
  emit({ kind: "page", name: "Demo", items: [editorFrame] }, ROOT, list);
  insertNodes(list, ROOT);
  loadNodes([...nodes.values()]);
}
