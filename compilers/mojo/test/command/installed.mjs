// Build complete applications with their actual command and package driver.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { limited, scratch, join } from "../support/build.mjs";
import { environment } from "../support/environment.mjs";
import { write } from "../support/program.mjs";

const consoleContract = `import { line } from "./console.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: line, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
`;

export async function emitInstalled(name, files, exports, autoImport) {
    const { run } = await import("../support/command.mjs");
    const at = scratch(name);
    environment(at, [], { common: true });
    const config = exports
        ? { targets: { mojo: { exports: { "src/main.ts": exports } } } }
        : { main: "src/main.ts", targets: ["mojo"] };
    if (name === "mixed") {
        config.slash = { module: "common:pattern", export: "literal" };
    }
    write(at, "tsonic.json", JSON.stringify({ ...config, autoImport }));
    for (const [path, text] of Object.entries(files)) {
        write(at, "src/" + path, path === "console.ts" ? consoleContract + text : text);
    }
    if (files["console.ts"] !== undefined) {
        write(at, "src/console.mojo", readFileSync("test/programs/console.mojo"));
    }
    const emitted = run(at, "build");
    assert.equal(emitted.code, 0, emitted.errors);
    return { at, out: emitted.out, folder: join(at, "out/mojo") };
}

export async function installed(name, files, options) {
    return buildInstalled(await emitInstalled(name, files), options);
}

export async function buildInstalled({ at, out }, options) {
    const { buildLine } = await import("../support/command.mjs");
    const built = limited(...buildLine(at, out, options), { cwd: at });
    assert.equal(built.code, 0, built.errors);
    return join(at, "app");
}

export function generated({ folder }, name = "tsonic_program/project/main") {
    return readFileSync(join(folder, name + ".mojo"), "utf8");
}

const { printing } = await import("../../../../tests/programs/applications/run.mjs");

export function fixture(name, main = readFileSync("test/programs/" + name + "/main.ts", "utf8")) {
    const files = { "main.ts": main, "console.ts": printing };
    for (const module of ["later", "worker"]) {
        if (main.includes('from "./' + module + '.js"')) {
            files[module + ".ts"] = readFileSync("test/programs/" + module + ".ts", "utf8");
        }
    }
    return files;
}
