import { build } from "@tsonic/host/build";
import { target } from "./target.mjs";

await build({ ...target, types: new URL("../compiler/target.d.ts", import.meta.url) });

// Build the reader only after the Rust backend API has been emitted.
if (process.argv.includes("--runtime")) {
    const { stageRuntime } = await import("./pattern-reader.mjs");
    const { fileURLToPath } = await import("node:url");
    await stageRuntime(await import("@tsonic/rust"), fileURLToPath(new URL("../dist/runtime/", import.meta.url)));
}
