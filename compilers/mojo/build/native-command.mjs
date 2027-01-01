// The finished command `tsonic-mojo`, which needs no Node:
//   node build/native-command.mjs PACKAGE NEW_DIRECTORY COMMAND…
// PACKAGE is what `command-package.mjs mojo` has written, with its environment from pixi. COMMAND is a `tsonic-mojo` that compiles it.
import { spawnSync } from "node:child_process";
import { chmod, copyFile, cp, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function ran(folder, command, words, env = process.env) {
    const { status, stdout, stderr, error } = spawnSync(command, words, {
        cwd: folder,
        env,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
    });
    if (status !== 0) {
        throw new Error(`${command} ends with ${status ?? error}\n${stderr.slice(-8000)}`);
    }
    return stdout;
}

// Threads of Mojo at the same time. Each of them needs memory.
export const threads = "1";

export async function nativeCommand(folder, output, [command, ...words], javascript = null) {
    const line = ran(folder, command, [...words, "build"])
        .split("\n")
        .find(text => text.startsWith("mojo build "));
    const prefix = (await realpath(folder)) + "/";
    const darwin = process.platform === "darwin";
    const target = darwin ? ["--target-triple", "arm64-apple-macosx11.0", "--target-cpu", "apple-m1"] : [];
    const env = darwin ? { ...process.env, MACOSX_DEPLOYMENT_TARGET: "11.0" } : process.env;
    ran(
        folder,
        join(folder, ".pixi/envs/default/bin/mojo"),
        [
            "build",
            "-O3",
            "--num-threads",
            threads,
            "-strip-file-prefix",
            prefix,
            ...target,
            ...line.split(" ").slice(2),
        ],
        env,
    );
    await installCommand(join(folder, "app"), output, javascript);
}

export async function installCommand(binary, output, javascript = null) {
    const name = javascript ? "tsonic-js" : "tsonic-mojo";
    const share = join(output, "share", name),
        program = join(output, "bin", name);
    await mkdir(output);
    await mkdir(join(output, "bin"));
    await mkdir(share, { recursive: true });
    await copyFile(binary, program);
    await chmod(program, 0o755);
    const source = javascript ?? root;
    await writeFile(
        join(share, "version"),
        JSON.parse(await readFile(join(source, "package.json"), "utf8")).version + "\n",
    );
    if (javascript) {
        await installReader(javascript, share);
    } else {
        await cp(join(root, "dist/mojo/tsonic_runtime"), join(share, "mojo/tsonic_runtime"), { recursive: true });
    }
}

async function installReader(source, share) {
    await mkdir(join(share, "command"));
    for (const file of ["reader.mjs", "reader-process.mjs", "steps.mjs", "support.mjs"]) {
        const input = join(source, "command", file),
            output = join(share, "command", file);
        if (file === "reader.mjs") {
            const text = await readFile(input, "utf8");
            await writeFile(output, text.replaceAll('"../reader/', '"../libraries/'));
        } else {
            await copyFile(input, output);
        }
    }
    for (const [folder, target] of [
        ["reader", "libraries"],
        ["dist/runtime", "runtime"],
        ["node_modules/typescript", "node_modules/typescript"],
    ]) {
        await cp(join(source, folder), join(share, target), { recursive: true, dereference: true });
    }
}

if (import.meta.main) {
    const [, , folder, output, ...command] = process.argv;
    if (command.length === 0) {
        throw new Error("Usage: node build/native-command.mjs PACKAGE NEW_DIRECTORY COMMAND…");
    }
    await nativeCommand(resolve(folder), resolve(output), command);
}
