import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";

test(
    "both native generations reproduce the bootstrap files",
    { skip: process.env.TSONIC_SELF !== "1" },
    async context => {
        const { TSONIC_CSHARP_COMMAND: command, TSONIC_NODE_NATIVE: provider } = process.env;
        assert.ok(command, "Set TSONIC_CSHARP_COMMAND to the JavaScript-hosted C# command");
        assert.ok(provider, "Set TSONIC_NODE_NATIVE to the node-native package");
        await mkdir(".temp", { recursive: true });
        const destination = join(await mkdtemp(resolve(".temp/self-")), "command");
        // The native command build compares all three file sets and their bytes before returning.
        execFileSync(process.execPath, ["build/native-command.mjs", command, provider, destination], {
            stdio: "inherit",
        });
        const root = join(destination, "generation-1/out/csharp");
        let files = 0,
            bytes = 0,
            links = 0;
        for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
            if (entry.isSymbolicLink()) {
                links += 1;
            }
            if (!entry.isFile()) {
                continue;
            }
            if (entry.parentPath === join(root, "native")) {
                const original = await readFile(join(entry.parentPath, entry.name));
                for (const round of [1, 2, 3]) {
                    const image = join(destination, "install-" + round, "bin", entry.name);
                    assert.ok(original.equals(await readFile(image)), image);
                }
            }
            files += 1;
            bytes += (await stat(join(entry.parentPath, entry.name))).size;
        }
        context.diagnostic(files + " files, " + bytes + " bytes, " + links + " links");
    },
);
