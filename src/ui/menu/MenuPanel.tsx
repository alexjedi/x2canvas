import { Download, ExternalLink, EyeOff, FolderOpen, SunMoon } from "lucide-react";
import { useState } from "react";
import { pickFile, saveFile } from "../../doc/file";
import { syncEnabled } from "../../doc/room";
import { toggleTheme } from "../../editor/actions";
import { toggleChrome } from "../../editor/state";
import { session } from "../../workspace/session";
import { ConfirmDialog } from "../ConfirmDialog";
import { Section } from "../controls/Section";
import { MenuRow } from "./MenuRow";

const REPOSITORY = "https://github.com/alexjedi/canvas";

export function MenuPanel() {
  const [opening, setOpening] = useState(false);

  return (
    <>
      <Section title="View">
        <MenuRow icon={<EyeOff size={14} />} label="Hide UI" hint="⌘\" onClick={toggleChrome} />
        <MenuRow icon={<SunMoon size={14} />} label="Light / dark" onClick={toggleTheme} />
      </Section>
      <Section title="File">
        <MenuRow icon={<Download size={14} />} label="Save as a file" onClick={() => void saveFile()} />
        {session.role !== "view" && <MenuRow icon={<FolderOpen size={14} />} label="Open file" onClick={() => setOpening(true)} />}
      </Section>
      <Section title="About">
        <MenuRow icon={<ExternalLink size={14} />} label="GitHub" hint="alexjedi/canvas" onClick={() => window.open(REPOSITORY, "_blank", "noopener")} />
      </Section>
      <ConfirmDialog
        open={opening}
        title="Open file"
        message={syncEnabled ? "The file opens as a new project. This project stays at its link." : "The file replaces the current document. This cannot be undone."}
        action="Choose file"
        onConfirm={pickFile}
        onClose={() => setOpening(false)}
      />
    </>
  );
}
