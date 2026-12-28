// The target supplies its own bootstrap and returns the entry for this reader.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stageCommand } from "../host/index.mjs";

export async function serviceCommand(rust, directory) {
    const require = createRequire(join(rust, "package.json"));
    const host = resolve(dirname(require.resolve("@tsonic/host/build")), "..");
    const { stageBackend } = await import(pathToFileURL(join(host, "launcher/release.mjs")));
    const { buildCommand } = await import(pathToFileURL(join(rust, "scripts/bootstrap.mjs")));
    const entry = await stageCommand(buildCommand, directory);
    return {
        stageBackend,
        compile(producer) {
            execFileSync(process.execPath, [entry, "build"], { cwd: producer, stdio: ["ignore", 2, 2] });
        }
    };
}
