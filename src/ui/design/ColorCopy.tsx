import type { Paint } from "../../doc/types";
import { prefs } from "../../editor/prefs";
import { formatColor } from "../color/convert";
import { CopyButton } from "../controls/CopyButton";

export function ColorCopy({ value, alpha = true }: { value: Paint | null; alpha?: boolean }) {
  return (
    <CopyButton
      tip="Copy colour"
      disabled={!value || !!value.gradient}
      className="bg-field"
      text={() => (value ? formatColor(value, prefs.notation, alpha) : "")}
    />
  );
}
