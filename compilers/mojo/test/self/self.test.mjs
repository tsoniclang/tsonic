// The finished command, compiled by itself. Run the two native generations with TSONIC_SELF=1.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
    copyFileSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    renameSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { commandPackage, commandSources } from "../../build/command-package.mjs";
import { nativeCommand } from "../../build/native-command.mjs";
import { limited, runMojo } from "../support/build.mjs";
import { command, folder, javascript, placed } from "../support/command.mjs";
import { environment } from "../support/environment.mjs";

const platform = [
    { tsonic: "../../libs/modules/node/native" },
    { tsonic: "../../libs/modules/js/native", direct: false },
];
const skip = process.env.TSONIC_SELF !== "1",
    own = join(folder, "compiler"),
    finished = join(folder, "finished");

const prebuilt = process.env.TSONIC_MOJO_PREBUILT;
const native = skip ? prebuilt : join(finished, "bin/tsonic-mojo");

if (!skip) {
    const path = process.env.TSONIC_SELF_REVISIONS;
    assert.ok(path, "Set TSONIC_SELF_REVISIONS to the source revision list");
    const lines = readFileSync(path, "utf8").trim().split(/\r?\n/);
    console.log("JavaScript source", javascript);
    for (const name of ["tsonic", "tsonic-js", "tsonic-mojo", "node-mojo", "globals-mojo"]) {
        const rows = lines.filter(line => line.split(/\s+/)[0] === name);
        assert.equal(rows.length, 1, "Expected one revision for " + name);
        const revision = rows[0].split(/\s+/)[1];
        assert.match(revision, /^[0-9a-f]{40}$/, "Invalid revision for " + name);
        console.log(name, revision);
    }
}

test("the command package finds its native files through linked script and output folders", async () => {
    const scripts = join(folder, "scripts"),
        parent = join(folder, "deep", "inside"),
        link = join(folder, "link");
    symlinkSync(fileURLToPath(new URL("../../build", import.meta.url)), scripts, "dir");
    mkdirSync(parent, { recursive: true });
    symlinkSync(parent, link, "dir");
    execFileSync(process.execPath, [join(scripts, "command-package.mjs"), "js", join(link, "package")], {
        timeout: 60_000,
    });
    const bytes = await import((await commandSources()).get("backend/libraries/bytes.ts").native);
    assert.equal(readdirSync(join(parent, "package/src/backend/libraries")).includes("bytes.mjs"), false);
    assert.equal(bytes.input, (await import("../../reader/bytes.mjs")).input);
});

// Keep each generation apart so that an old file cannot supply a missing output.
function contents(root, saved) {
    const files = new Map(),
        links = new Map(),
        directories = [];
    const pending = [root];
    while (pending.length) {
        const parent = pending.pop();
        for (const row of readdirSync(parent, { withFileTypes: true })) {
            const path = join(parent, row.name),
                key = path.slice(root.length + 1);
            if (row.isSymbolicLink()) {
                links.set(key, readlinkSync(path));
            } else if (row.isDirectory()) {
                directories.push(key);
                pending.push(path);
            } else {
                assert.ok(row.isFile(), key);
                files.set(key, readFileSync(path));
            }
        }
    }
    renameSync(root, join(folder, saved));
    return { files, links, directories: directories.sort() };
}

function same(first, second) {
    assert.deepEqual(second.directories, first.directories);
    assert.deepEqual(second.links, first.links);
    assert.deepEqual([...second.files.keys()].sort(), [...first.files.keys()].sort());
    for (const [path, bytes] of first.files) {
        assert.ok(second.files.get(path).equals(bytes), path);
    }
}

test("the native compiler platform preserves words, float bits and character boundaries", () => {
    const source = join(folder, "platform.mojo");
    copyFileSync("test/command/platform.mojo", source);
    const result = runMojo(source, ["-I", "platform", "-I", "platform/backend", "-I", "dist/mojo", "-O3"]);
    assert.equal(result.code, 0, result.errors);
});

test("the compiler that Mojo built gives the same output as Node over two generations", { skip }, async context => {
    await commandPackage("mojo", own);
    environment(own, platform, { common: true });
    await nativeCommand(own, finished, command);
    const output = join(own, "out/mojo"),
        reference = contents(output, "node-output");
    assert.ok(reference.files.has("start.mojo"));
    const bytes = [...reference.files.values()].reduce((n, data) => n + data.length, 0);
    context.diagnostic(reference.files.size + " files, " + bytes + " bytes, " + reference.links.size + " links");
    const next = join(folder, "second");
    await nativeCommand(own, next, [join(finished, "bin/tsonic-mojo")]);
    same(reference, contents(output, "first-output"));
    const { code, errors } = limited(join(next, "bin/tsonic-mojo"), ["build"], { cwd: own });
    assert.equal(code, 0, errors);
    same(reference, contents(output, "second-output"));
});

test("the two hosts give identical source literals for both widths of float", { skip: !native }, () => {
    const at = placed("literals", "test/command/hello", [], "src/main.ts", () =>
        [
            "const value: float32 = 0.1;",
            "const tiny: float32 = 1.40129846e-45;",
            "const negative: float64 = -0.0;",
            "const zero: float32 = -0.0;",
            "export function main(): void {",
            '    if (float64(value) <= 0.1 || tiny <= 0.0) throw new Error("single");',
            '    if (1.0 / negative > 0.0 || 1.0 / zero > 0.0) throw new Error("zero");',
            "}",
        ].join("\n"),
    );
    function build([program, ...args], name) {
        const { code, errors } = limited(program, [...args, "build"], { cwd: at });
        assert.equal(code, 0, errors);
        return contents(join(at, "out/mojo"), name);
    }
    same(build(command, "node-literals"), build([native], "native-literals"));
});

test("the finished command works where neither `node` nor `npm` can be found", { skip: !native }, () => {
    const at = placed("alone", "test/command/hello", []),
        empty = join(folder, "empty"),
        env = { ...process.env, PATH: "/usr/bin:/bin" };
    mkdirSync(empty);
    for (const name of ["node", "npm"]) {
        writeFileSync(join(empty, name), "#!/bin/sh\nexit 99\n", { mode: 0o755 });
    }
    const run = word => limited(native, [word], { cwd: at, env: { ...env, PATH: empty + ":" + env.PATH } });
    assert.match(run("--version").out, /^tsonic-mojo \d/);
    for (const word of ["check", "build"]) {
        const { code, errors } = run(word);
        assert.equal(code, 0, errors);
    }
});

// The same JavaScript command on the native host, against its own command cases.
test("the JavaScript compiler built by Mojo runs the JavaScript command suite", { skip }, async () => {
    const project = join(folder, "javascript"),
        output = join(folder, "js-install");
    await commandPackage("mojo", project, javascript);
    environment(project, platform, { common: true });
    await nativeCommand(project, output, command, javascript);
    const env = { ...process.env, TSONIC_JS_NATIVE: join(output, "bin/tsonic-js") };
    const result = limited(process.execPath, ["--test", "test/command/command-js.test.mjs"], { cwd: javascript, env });
    assert.equal(result.code, 0, result.out + result.errors);
});
