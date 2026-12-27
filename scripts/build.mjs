import { constants, copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "@tsonic/host/build";
import { patternReader } from "./pattern-reader.mjs";
import { target } from "./target.mjs";

await build({
    ...target,
    types: new URL("../compiler/target.d.ts", import.meta.url),
    // The command copies this package into each output.
    async assemble(directory) {
        const source = new URL("../src/runtime/", import.meta.url), runtime = join(directory, "mojo/tsonic_runtime");
        await mkdir(runtime, { recursive: true });
        for (const name of await readdir(source, { recursive: true })) {
            if (name.endsWith(".mojo")) await copyFile(new URL(name, source), join(runtime, basename(name)), constants.COPYFILE_EXCL);
        }
        const api = await import(pathToFileURL(join(directory, "index.js")));
        await writeFile(join(runtime, "pattern_reader.mojo"), await patternReader(api), { flag: "wx" });
    },
});
