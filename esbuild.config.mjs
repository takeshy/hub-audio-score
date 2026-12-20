import esbuild from "esbuild";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";

const prod = process.argv[2] === "production";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const licenses = ["pdf-lib/LICENSE.md", "@pdf-lib/standard-fonts/LICENSE.md",
  "@pdf-lib/upng/LICENSE", "pdf-lib/node_modules/pako/LICENSE", "pdf-lib/node_modules/tslib/LICENSE.txt"]
  .map(path => path + "\n" + read("./node_modules/" + path).trim())
  .join("\n\n");

// Both hosts wrap main.js in a function. Keep the host switch on its own
// line so the Desktop patch never contains minified code or embedded assets.
const flag = desktop => `const __KIOKUFLOW_DESKTOP__ = ${desktop};`;
const header = "// Audio Score for KiokuFlow";
const options = {
  entryPoints: ["src/main.ts"],
  outfile: "main.js",
  bundle: true,
  platform: "browser",
  format: "cjs",
  target: "es2020",
  banner: { js: flag(false) + "\n" + header },
  footer: { js: `/*!\n${licenses}\n*/` },
  // React comes from the host. TF's browser build has optional Node branches.
  external: ["react", "react-dom", "react-dom/client", "fs", "util", "node-fetch", "crypto", "string_decoder"],
  alias: {
    "@tensorflow/tfjs": "@tensorflow/tfjs/dist/tf.fesm.min.js",
    "@tonejs/midi": "@tonejs/midi/build/Midi.js",
  },
  define: {
    process: "undefined",
    "process.env.NODE_ENV": '"production"',
    DEMUCS_LOADER_JS: JSON.stringify(read("./vendor/demucs_onnx_simd.js")),
    ORT_WORKER_JS: JSON.stringify(read("./node_modules/onnxruntime-web/dist/ort.wasm.min.js")),
    ORT_WASM_MODULE_JS: JSON.stringify(read("./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs")),
  },
  loader: { ".bin": "binary", ".png": "dataurl" },
  minify: prod,
  sourcemap: prod ? false : "inline",
  logLevel: "info",
};

if (!prod) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
  const bundle = read("./main.js");
  if (!bundle.startsWith(options.banner.js + "\n")) throw new Error("Missing host switch");
  if (/\bcreateElement\s*\(\s*["'`]script["'`]|<script\b|\bimportScripts\s*\(/i.test(bundle)) {
    throw new Error("Unexpected script loader in plugin bundle");
  }
  await mkdir("patches", { recursive: true });
  await writeFile("patches/kiokuflow-desktop.patch",
    `--- a/main.js\n+++ b/main.js\n@@ -1,2 +1,2 @@\n-${flag(false)}\n+${flag(true)}\n ${header}\n`);
}
