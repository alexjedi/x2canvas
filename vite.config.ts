import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const gateway = env.VITE_X2_GATEWAY ?? "";
  const sdk = decodeURIComponent(new URL(env.X2SDK_TS || "../x2sdk/ts", import.meta.url).pathname);
  const relayed = gateway !== "" && !gateway.includes("://");

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { x2sdk: sdk } },
    server: {
      fs: { allow: [".", sdk] },
      proxy: relayed ? { "/.well-known/x2": { target: `http://${gateway}`, ws: true, changeOrigin: true } } : undefined,
    },
    build: { chunkSizeWarningLimit: 700, rollupOptions: { input: gateway ? ["index.html", "streams/index.html"] : ["index.html"] } },
  };
});
