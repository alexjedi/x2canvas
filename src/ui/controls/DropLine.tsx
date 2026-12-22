import { cx } from "./cx";

export function DropLine({ edge }: { edge: "above" | "below" }) {
  return (
    <span
      className={cx(
        "pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-bl transition-opacity duration-150 ease-out starting:opacity-0",
        edge === "above" ? "top-0" : "bottom-0",
      )}
    />
  );
}
