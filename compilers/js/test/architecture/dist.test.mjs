import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
    appendFileSync,
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { frontend, nodeLibrary, common, platform } from "../../build/platform/inputs.mjs";

// This package with its `dist`, and copies of the frontend and its libraries, all in another place.
const work = mkdtempSync(join(tmpdir(), "tsonic-dist-")),
    own = join(work, "tsonic-js"),
    host = join(work, "compilers/shared"),
    library = join(work, "node-js");
const runtime = join(work, "common");
const backend = join(work, "platform-js");
after(() => rmSync(work, { recursive: true }));
before(() => {
    for (const name of [
        "LICENSE",
        "README.md",
        "package.json",
        "dist",
        "src",
        "build",
        "command",
        "reader",
        "runtime",
    ]) {
        cpSync(name, join(own, name), { recursive: true });
    }
    for (const name of ["package.json", "src", "bootstrap", "../../cli/command/src", "LICENSE.md"]) {
        cpSync(join(frontend, name), join(host, name), { recursive: true });
    }
    for (const name of ["package.json", "src", "node-types"]) {
        cpSync(join(nodeLibrary, name), join(library, name), { recursive: true });
        cpSync(join(platform, name), join(backend, name), { recursive: true });
    }
    cpSync(join(common, "src"), join(runtime, "src"), { recursive: true });
    mkdirSync(join(own, "node_modules/@tsonic"), { recursive: true });
    for (const [folder, name] of [
        [host, "@tsonic/host"],
        [runtime, "@tsonic/common"],
        [backend, "@tsonic/platform-js"],
        [library, "@tsonic/node-js"],
        [resolve("node_modules/typescript"), "typescript"],
    ]) {
        symlinkSync(folder, join(own, "node_modules", name));
    }
});

function run(program, ...words) {
    const { status, stdout, stderr } = spawnSync(program, words, {
        cwd: own,
        encoding: "utf8",
        timeout: 60_000,
        env: { ...process.env, npm_config_offline: "true" },
    });
    return { status, text: stdout + stderr };
}
const checked = () => run(process.execPath, "build/check-dist.mjs"),
    packed = () => run("npm", "pack", "--dry-run", "--silent");

test("the same files in another place belong to this dist", () => {
    for (const { status, text } of [checked(), packed()]) {
        assert.equal(status, 0, text);
    }
});

for (const [name, path] of [
    ["another frontend", join(host, "src/index.ts")],
    ["a frontend with another command", join(host, "../../cli/command/src/run.ts")],
    ["another build of the frontend", join(host, "bootstrap/project.mjs")],
    ["another licence", join(host, "LICENSE.md")],
    ["another runtime", join(runtime, "src/failure.ts")],
    ["another declaration", join(library, "node-types/process.d.ts")],
    ["another platform source", join(backend, "src/loop.ts")],
    ["another node-js", join(library, "src/fs.ts")],
    ["another source of this package", join(own, "src/index.ts")],
]) {
    test(name + " beside an old dist is refused, also by npm pack", () => {
        const text = readFileSync(path);
        appendFileSync(path, "\n// another one\n");
        try {
            for (const answer of [checked(), packed()]) {
                assert.notEqual(answer.status, 0);
                assert.match(answer.text, /Rebuild before packing/);
            }
        } finally {
            writeFileSync(path, text);
        }
        assert.equal(checked().status, 0);
    });
}
