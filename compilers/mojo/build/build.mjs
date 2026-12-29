import { constants, copyFile, mkdir, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { build } from "@tsonic/host/build";
import { target } from "./target.mjs";

await build({
    ...target,
    types: new URL("target.d.ts", import.meta.url),
    // The command copies this package into each output.
    async assemble(directory) {
        const source = new URL("../runtime/", import.meta.url),
            runtime = join(directory, "mojo/tsonic_runtime");
        await mkdir(runtime, { recursive: true });
        for (const name of await readdir(source, { recursive: true })) {
            if (name.endsWith(".mojo")) {
                await copyFile(new URL(name, source), join(runtime, basename(name)), constants.COPYFILE_EXCL);
            }
        }
    },
});
