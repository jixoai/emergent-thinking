import { defineConfig } from "tsdown/config";

export default defineConfig({
  clean: true,
  dts: true,
  entry: ["src/index.ts", "src/cli.ts"],
  format: ["es"],
  target: "node22",
  unbundle: true,
});
