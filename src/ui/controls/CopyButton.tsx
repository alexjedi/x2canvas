import { Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "./IconButton";

const COPIED_FOR = 1600;

interface CopyButtonProps {
  tip: string;
  text: () => string;
  disabled?: boolean;
  className?: string;
}

export function CopyButton({ tip, text, disabled, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function copy() {
    void navigator.clipboard.writeText(text()).then(() => {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_FOR);
    });
  }

  return (
    <IconButton tip={copied ? "Copied" : tip} disabled={disabled} className={className} onClick={copy}>
      {copied ? (
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M4 12l5 5L20 6"
            pathLength={1}
            strokeDasharray={1}
            className="transition-[stroke-dashoffset] duration-[160ms] ease-out [stroke-dashoffset:0] starting:[stroke-dashoffset:1]"
          />
        </svg>
      ) : (
        <Copy size={13} />
      )}
    </IconButton>
  );
}
