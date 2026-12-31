// The command and the readers as one package that `tsonic-js` builds, once for each test file, and packages that it builds.
import assert from "node:assert/strict";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { commandPackage } from "../../build/command-package.mjs";
import { limited, limitedCompiler, scratch } from "./build.mjs";
import { environment } from "./environment.mjs";

function javascriptRoot() {
    const root = process.env.TSONIC_JS_ROOT;
    if (root) {
        assert.ok(isAbsolute(root), "TSONIC_JS_ROOT must be an absolute path");
        return root;
    }
    assert.notEqual(process.env.TSONIC_SELF, "1", "Set TSONIC_JS_ROOT to the JavaScript target for the self build");
    return fileURLToPath(new URL("..", import.meta.resolve("@tsonic/javascript")));
}
export const javascript = javascriptRoot();
const compiler = fileURLToPath(new URL("../../build/node-command.mjs", import.meta.url));
export const folder = scratch("command");
export async function buildCommand(name, entry) {
    const own = join(folder, name);
    await commandPackage("js", own);
    if (entry) {
        cpSync(entry, join(own, "src/backend/command/main.ts"));
    }
    const made = await limitedCompiler(process.execPath, [compiler, own], own);
    if (made.code !== 0) {
        throw new Error(made.errors.slice(0, 4000));
    }
    return join(own, "out/js/start.mjs");
}

const start = process.env.TSONIC_MOJO_COMMAND ?? (await buildCommand("package"));
if (!isAbsolute(start)) {
    throw new Error("TSONIC_MOJO_COMMAND must name an absolute path");
}

// The words that start the command.
export const command = [process.execPath, "--max-old-space-size=8000", start];
export const run = (at, ...words) => limited(process.execPath, [start, ...words], { cwd: at });

// A copy of a package in a new folder with an environment, after a change of one of its files.
export function placed(name, source, packages, path = null, change = text => text) {
    const at = join(folder, name);
    cpSync(source, at, { recursive: true });
    environment(at, packages, { common: true });
    if (path !== null) {
        writeChanged(join(at, path), change);
    }
    return at;
}

function writeChanged(path, change) {
    const old = readFileSync(path, "utf8"),
        text = change(old);
    if (text === old) {
        throw new Error("Nothing changed in " + path);
    }
    writeFileSync(path, text);
}

// The printed invocation in the environment of the client.
// The words of a printed line. A path with a space stands in quotes.
function wordsOf(line) {
    return line.match(/(?:'[^']*'|\\'|[^\s'])+/g).map(word => word.replace(/'([^']*)'|\\(')/g, "$1$2"));
}

export function buildLine(at, out, options = []) {
    const words = out.split("\n").find(text => text.startsWith("mojo build "));
    if (!words) {
        throw new Error("No Mojo build line in " + out);
    }
    const root = join(at, ".pixi/envs/default");
    return [
        join(root, "bin/mojo"),
        ["build", "-I", join(root, "lib/mojo"), ...(options.flags ?? options), ...wordsOf(words).slice(2)],
    ];
}

// Builds the package and then its program with the line that the command prints. `options` are more options of `mojo build`.
export function builtBy(at, options = []) {
    const { code, out, errors } = run(at, "build");
    if (code !== 0) {
        throw new Error(errors);
    }
    return runBuilt(at, out, options);
}

export function runBuilt(at, out, options = []) {
    const built = limited(...buildLine(at, out, options), { cwd: at });
    if (built.code !== 0) {
        throw new Error(built.errors);
    }
    return limited(join(at, "app"), [], {}, options);
}

export function exporting(name, selection) {
    const at = placed(name, "test/command/hello", []);
    writeFileSync(join(at, "tsonic.json"), JSON.stringify({ targets: { mojo: { exports: selection } } }));
    return at;
}

export function echo(keyword = "") {
    return [
        'import { attr, inline, cname } from "lang:attributes";',
        'attr(inline, cname("tsonic_echo"));',
        keyword + "function echo(x:int32):int32 { return x; }",
    ].join("\n");
}

export function echoApplication() {
    const at = placed(
        "exported-symbol",
        "test/command/hello",
        [],
        "src/main.ts",
        () => echo() + '\nexport function main():void { if (echo(42) !== 42) throw new Error("echo"); }',
    );
    // The Darwin linker can discard an unreferenced definition in an executable.
    // Call the symbol from a separate translation unit so inlining cannot hide a broken export.
    if (process.platform === "darwin") {
        writeFileSync(
            join(at, "caller.c"),
            [
                "#include <stdint.h>",
                "#include <stdio.h>",
                "extern int32_t tsonic_echo(int32_t);",
                "__attribute__((constructor)) static void check(void) {",
                '    printf("%d\\n", (int)tsonic_echo(-123));',
                "}",
            ].join("\n"),
        );
        const caller = limited("cc", ["-c", "caller.c", "-o", "caller.o"], { cwd: at });
        assert.equal(caller.code, 0, caller.errors);
        return builtBy(at, ["-Xlinker", join(at, "caller.o")]);
    }
    const app = builtBy(at);
    assert.equal(app.code, 0, app.errors);
    return limited("nm", ["-g", "--defined-only", join(at, "app")]);
}

export function sharedSymbols(at) {
    const made = run(at, "build");
    assert.equal(made.code, 0, made.errors);
    const root = join(at, "out/mojo");
    const {
        exports: [entry],
    } = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
    const file = join(root, ...entry.module.split(".")) + ".mojo";
    const library = process.platform === "darwin" ? "libecho.dylib" : "libecho.so";
    const built = limited(
        join(at, ".pixi/envs/default/bin/mojo"),
        ["build", "--emit", "shared-lib", "-I", root, file, "-o", library],
        { cwd: at },
    );
    assert.equal(built.code, 0, built.errors);
    return limited("nm", ["-g", "--defined-only", library], { cwd: at });
}
