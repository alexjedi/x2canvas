import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { StreamsPage } from "./StreamsPage";
import "../styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StreamsPage />
  </StrictMode>,
);
