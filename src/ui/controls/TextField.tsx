import type { ComponentProps } from "react";
import { cx } from "./cx";

export function TextField({ label, className, ...rest }: ComponentProps<"input"> & { label: string }) {
  return (
    <label className={cx("flex h-8 items-center gap-2 rounded-lg bg-field px-2.5 transition-colors focus-within:bg-field-2 hover:bg-field-2", className)}>
      <span className="text-tx-2">{label}</span>
      <input {...rest} className="min-w-0 flex-1 bg-transparent text-right text-tx outline-none placeholder:text-tx-4" />
    </label>
  );
}
