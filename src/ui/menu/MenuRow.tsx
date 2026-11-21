import type { ReactNode } from "react";
import { Button } from "../controls/Button";

export function MenuRow({ icon, label, hint, onClick }: { icon: ReactNode; label: string; hint?: string; onClick: () => void }) {
  return (
    <Button variant="ghost" className="justify-start gap-2 px-2" onClick={onClick}>
      {icon}
      <span className="text-tx">{label}</span>
      {hint && <span className="ml-auto text-tx-3">{hint}</span>}
    </Button>
  );
}
