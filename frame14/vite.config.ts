import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";

// The add-on's version (config.yaml), compiled into the bundle so a page can
// tell when the server under it has been updated (src/lib/appVersion.ts).
const version =
  readFileSync(new URL("./config.yaml", import.meta.url), "utf-8").match(
    /^version:\s*["']?([^"'\s]+)/m,
  )?.[1] ?? "";

/**
 * Two things the built page says of itself (0.186.0).
 *
 * **The app's chunk, named.** src/main.tsx is a small entry that asks for the
 * app with `import()`, and a chunk asked for that way is named nowhere in
 * index.html: the browser would learn of it only once the entry ran, and the
 * service worker — which keeps the files the page names (public/sw.js's
 * assetsOf) and drops the rest with each new build — would never keep it. A
 * `modulepreload` link says both: fetch it beside the entry, and it is one of
 * the page's files.
 *
 * **Which build it is.** index.html's `__FRAME14_BUILD__` becomes a hash of
 * the page as built and the hashed files it runs — its inline scripts, the
 * entry, the app's chunk — so any change to any of them is another build. A screen kept for the next launch
 * (src/lib/keptScreen.ts) is put up only by the build that kept it.
 */
function describePage(): Plugin {
  return {
    name: "frame14:describe-page",
    transformIndexHtml: {
      order: "post",
      handler(html, { chunk }) {
        // No chunk: the dev server, which has no chunks to name.
        const app = chunk?.dynamicImports ?? [];
        const build = createHash("sha256")
          .update(html)
          .update([chunk?.fileName ?? "", ...app].join("\n"))
          .digest("hex")
          .slice(0, 12);
        return {
          html: html.replaceAll("__FRAME14_BUILD__", build),
          tags: app.map((file) => ({
            tag: "link",
            attrs: { rel: "modulepreload", crossorigin: true, href: `/${file}` },
            injectTo: "head" as const,
          })),
        };
      },
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  // The React Compiler (0.144.1, the user's ask): every component and hook
  // under src is memoised by the compiler at build time — @rolldown/plugin-
  // babel runs babel-plugin-react-compiler with the React plugin's preset.
  // The lint's react-hooks rules are the compiler's own checks: a file they
  // fail is one the compiler would skip, so they stay errors.
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), describePage()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
      "/socket.io": {
        target: "http://localhost:4000",
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
