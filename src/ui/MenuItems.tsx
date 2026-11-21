import { ownRoom, roomId } from "../doc/room";
import { nodes } from "../doc/store";
import {
  addAutoLayout,
  copyToSystem,
  cutToSystem,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  copyAsSvg,
  pasteFromSystem,
  reorder,
  toggleSelected,
  ungroupSelection,
} from "../editor/actions";
import { editor } from "../editor/state";
import { leaveRoom, shareDocument } from "../sync/share";
import { useFrame } from "./hooks";
import { MenuItem, MenuSeparator } from "./MenuItem";

export function MenuItems() {
  const empty = useFrame(() => editor.selection.length === 0);
  const container = useFrame(() => editor.selection.some((id) => (nodes.get(id)?.children.length ?? 0) > 0));
  const hidden = useFrame(() => editor.selection.length > 0 && editor.selection.every((id) => !nodes.get(id)?.visible));
  const locked = useFrame(() => editor.selection.length > 0 && editor.selection.every((id) => nodes.get(id)?.locked));

  return (
    <>
      <MenuItem label="Copy" hint="⌘C" disabled={empty} onSelect={copyToSystem} />
      <MenuItem label="Cut" hint="⌘X" disabled={empty} onSelect={cutToSystem} />
      <MenuItem label="Copy as SVG" disabled={empty} onSelect={copyAsSvg} />
      <MenuItem label="Paste" hint="⌘V" onSelect={pasteFromSystem} />
      <MenuItem label="Duplicate" hint="⌘D" disabled={empty} onSelect={duplicateSelection} />
      <MenuItem label="Delete" hint="⌫" disabled={empty} onSelect={deleteSelection} />
      <MenuSeparator />
      <MenuItem label="Group" hint="⌘G" disabled={empty} onSelect={groupSelection} />
      <MenuItem label="Ungroup" hint="⇧⌘G" disabled={!container} onSelect={ungroupSelection} />
      <MenuItem label="Add auto layout" hint="⇧A" disabled={empty} onSelect={addAutoLayout} />
      <MenuSeparator />
      <MenuItem label="Bring to front" hint="]" disabled={empty} onSelect={() => reorder("front")} />
      <MenuItem label="Send to back" hint="[" disabled={empty} onSelect={() => reorder("back")} />
      <MenuSeparator />
      <MenuItem label={hidden ? "Show" : "Hide"} hint="⇧⌘H" disabled={empty} onSelect={() => toggleSelected("visible")} />
      <MenuItem label={locked ? "Unlock" : "Lock"} hint="⇧⌘L" disabled={empty} onSelect={() => toggleSelected("locked")} />
      {import.meta.env.VITE_X2_GATEWAY && (
        <>
          <MenuSeparator />
          <MenuItem label={roomId ? "Copy room link" : "Share as a room"} onSelect={shareDocument} />
          {roomId !== ownRoom && <MenuItem label="Leave room" onSelect={leaveRoom} />}
        </>
      )}
    </>
  );
}
