import { useState } from "react";
import { cx } from "../controls/cx";

interface InlineNameProps {
  name: string;
  onRename: (name: string) => void;
  className?: string;
  renaming?: boolean;
  framed?: boolean;
  onEnd?: () => void;
}

export function InlineName({ name, onRename, className, renaming, framed, onEnd }: InlineNameProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? (renaming ? name : null);

  if (value === null) {
    return (
      <span onDoubleClick={renaming === undefined ? () => setDraft(name) : undefined} className={cx("min-w-0 flex-1 truncate", framed && "-mx-1 cursor-text rounded-sm px-1 py-0.5 outline-1 -outline-offset-1 outline-transparent transition-[outline-color] hover:outline-field-3", className)}>
        {name}
      </span>
    );
  }

  const end = () => {
    setDraft(null);
    onEnd?.();
  };

  return (
    <input
      autoFocus
      aria-label="Name"
      value={value}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        onRename(value);
        end();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") end();
      }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      className="-mx-1 min-w-0 flex-1 rounded-sm bg-field-2 px-1 text-tx outline-none"
    />
  );
}
