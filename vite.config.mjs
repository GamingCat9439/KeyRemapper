export default {
  base: "./",
  root: "apps/desktop/renderer",
  build: { outDir: "../../../dist", emptyOutDir: true },
  esbuild: { jsx: "automatic" },
  test: { root: process.cwd() },
};
