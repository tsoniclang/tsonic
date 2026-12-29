import { cp } from "node:fs/promises";
import { basename } from "node:path";
import { build } from "@tsonic/host/build";
import { target } from "./target.mjs";

await build({ ...target, types: new URL("target.d.ts", import.meta.url) });

if (process.argv.includes("--runtime")) {
    await cp(new URL("../runtime/", import.meta.url), new URL("../dist/runtime/", import.meta.url), {
        recursive: true,
        filter: path => !["target", "Cargo.lock"].includes(basename(path)),
    });
}
