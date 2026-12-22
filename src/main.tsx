import { projectId, projectPath } from "./route";
import "./styles.css";

const linkedRoom = import.meta.env.VITE_X2_GATEWAY ? decodeURIComponent(location.hash.slice(1)).toLowerCase().replace(/[^a-z0-9_-]/g, "") : "";

if (projectId) void import("./ui/openEditor").then((entry) => entry.openEditor(projectId));
else if (linkedRoom) location.replace(projectPath(linkedRoom));
else void import("./ui/dashboard/openDashboard").then((entry) => entry.openDashboard());
