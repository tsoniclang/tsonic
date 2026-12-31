import { copyFile, cp, mkdir, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build, loadCompiler } from "@tsonic/host/build";
import { installCommand } from "./command-package.mjs";
import { firstCommand, startText } from "./first-command.mjs";
import { compilerIndex } from "./load-compiler.mjs";
import { runtimeFiles } from "./project.mjs";
import { target } from "./target.mjs";

// The released compiler has written `compiler`. That one writes the command and the interface as one program in its place, and
// nothing else of it stays.
async function compiled(api, directory) {
    const first = join(directory, "../first"),
        whole = join(directory, "compiler");
    await rename(whole, first);
    installCommand(first);
    const entries = await firstCommand(api, whole, resolve("dist/compiler"), { application: first });
    for (const name of ["platform.mjs", "platform"]) {
        await cp(join(first, name), join(whole, name), { recursive: true });
    }
    await writeFile(join(directory, "start.mjs"), startText(entries, "./compiler"));
    return { entries, source: compilerIndex(entries) };
}

await build({
    ...target,
    types: new URL("target.d.ts", import.meta.url),
    async assemble(directory) {
        const runtime = join(directory, "runtime");
        await mkdir(runtime, { recursive: true });
        for (const [name, file] of await runtimeFiles()) {
            await copyFile(file, join(runtime, name));
        }
        const api = await loadCompiler(join(directory, "compiler"));
        // Include the license for the shared frontend in the package.
        await copyFile(
            new URL("../LICENSE.md", import.meta.resolve("@tsonic/host/build")),
            join(directory, "LICENSE-tsonic.md"),
        );
        return compiled(api, directory);
    },
});
