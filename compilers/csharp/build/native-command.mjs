// Usage: node build/native-command.mjs JS_BOOTSTRAP_ENTRY NODE_NATIVE FRESH_DESTINATION
// Each invocation of a compiler runs separately from restore and publish.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { root } from "./command-package.mjs";
import { assemble, runtimeSources } from "./target.mjs";

async function generated(folder) {
    const out = join(folder, "out/csharp");
    const tree = new Map();
    for (const file of await readdir(out, { recursive: true, withFileTypes: true })) {
        if (!file.isFile()) {
            continue;
        }
        const path = join(file.parentPath, file.name);
        tree.set(path.slice(out.length + 1), await readFile(path));
    }
    assert.ok(tree.has("manifest.json") && [...tree.keys()].some(name => /^generated\/.+\/[^/]+\.cs$/.test(name)));
    return tree;
}

function compare(expected, actual) {
    assert.deepEqual([...actual.keys()].sort(), [...expected.keys()].sort());
    for (const [name, bytes] of actual) {
        if (!bytes.equals(expected.get(name))) {
            throw new Error("Generation differs at " + name);
        }
    }
}

async function publish(cwd, install, runtime, generatedFiles) {
    const args = ["publish", "Command.csproj", "-c", "Release", "--no-restore", "-o", join(cwd, "publish")];
    if (generatedFiles.has("Tsonic.targets")) {
        args.push("-p:CustomAfterMicrosoftCommonTargets=" + join(cwd, "out/csharp/Tsonic.targets"));
    }
    execFileSync("dotnet", args, { cwd, stdio: "inherit" });
    const bin = join(install, "bin"),
        share = join(install, "share/tsonic-csharp");
    await mkdir(bin, { recursive: true });
    await mkdir(share, { recursive: true });
    const executable = join(bin, "tsonic-csharp");
    await copyFile(join(cwd, "publish/tsonic-csharp"), executable);
    // The generated imports resolve the SDK's published images beside the command.
    for (const name of generatedFiles.keys()) {
        if (dirname(name) === "native") {
            const image = basename(name);
            await copyFile(join(cwd, "publish", image), join(bin, image));
        }
    }
    await cp(runtime, join(share, "runtime"), { recursive: true });
    const info = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    await writeFile(join(share, "version"), info.version + "\n");
    return executable;
}

async function build(bootstrap, provider, destination) {
    await mkdir(destination);
    const runtime = join(destination, "runtime");
    await runtimeSources(runtime);
    let command = [process.execPath, bootstrap];
    let expected;
    for (const round of [1, 2, 3]) {
        const cwd = join(destination, "generation-" + round);
        await assemble(cwd, provider);
        execFileSync("dotnet", ["restore", "Command.csproj"], { cwd, stdio: "inherit" });
        const [file, ...prefix] = command;
        execFileSync(file, [...prefix, "build"], {
            cwd,
            stdio: "inherit",
            env: { ...process.env, TSONIC_CSHARP_RUNTIME: runtime },
        });
        const actual = await generated(cwd);
        if (expected) {
            compare(expected, actual);
        } else {
            expected = actual;
        }
        const install = join(destination, "install-" + round);
        command = [await publish(cwd, install, runtime, actual)];
    }
    console.log(command[0]);
}

const [bootstrap, provider, destination] = process.argv.slice(2);
if (!destination) {
    throw new Error("Expected JS bootstrap entry, node-native and a fresh destination");
}
await build(await realpath(bootstrap), await realpath(provider), resolve(destination));
