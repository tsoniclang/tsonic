// The store of the report about C# sources: when a command starts the inspector, and when it does not.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";
import { temporaryDirectory } from "../support/temporary.mjs";

const main = `import { Calc } from "./native/calc.cs";
import { attr, native } from "lang:attributes";
attr(native({ binds: Calc.grown, thread: "any", requires: "nothing", fails: false, reenters: false }));
declare function grown(value: int32): int32;
export function main(): void {
    if (grown(3) !== 4) {
        throw new Error("calc");
    }
}
`;
const calc = "public static class Calc { public static int grown(int value) { return value + 1; } }\n";
const files = at =>
    readdirSync(at, { recursive: true })
        .map(name => join(at, name))
        .filter(path => statSync(path).isFile())
        .sort();
const contents = at => files(at).map(path => [path, readFileSync(path, "utf8")]);

// An application with one source class. The dotnet of its PATH writes down each start of the inspector.
function project(name) {
    const at = temporaryDirectory("csharp store " + name + " ");
    application(at);
    mkdirSync(join(at, "src/native"), { recursive: true });
    writeFileSync(join(at, "src/native/calc.cs"), calc);
    writeFileSync(join(at, "src/main.ts"), main);
    writeFileSync(join(at, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    const bin = join(at, "tools");
    const log = join(bin, "inspected.txt");
    mkdirSync(bin);
    const found = process.env.PATH.split(delimiter)
        .map(folder => join(folder, "dotnet"))
        .find(path => statSync(path, { throwIfNoEntry: false })?.isFile());
    const record = `for word in "$@"; do [ "$word" = --sources ] && echo started >> "${log}"; done`;
    writeFileSync(join(bin, "dotnet"), `#!/bin/sh\n${record}\nexec "${found}" "$@"\n`);
    chmodSync(join(bin, "dotnet"), 0o755);
    const env = { ...process.env, PATH: bin + delimiter + process.env.PATH };
    // Whether the command succeeded, and how often it started the inspector.
    const build = (expected = 0) => {
        writeFileSync(log, "");
        const command = resolve(process.env.TSONIC_CSHARP_COMMAND);
        const made = spawnSync(process.execPath, [command, "build"], {
            cwd: at,
            env,
            timeout: 60000,
            encoding: "utf8",
        });
        assert.equal(made.status, expected, made.stdout + made.stderr);
        return readFileSync(log, "utf8").split("\n").length - 1;
    };
    return { at, build };
}
const entries = at => files(join(at, "node_modules/.cache/tsonic/csharp"));

test("the second build does not start the inspector and gives the same bytes", () => {
    const { at, build } = project("second");
    assert.equal(build(), 1);
    const made = contents(join(at, "out"));
    assert.equal(build(), 0);
    assert.deepEqual(contents(join(at, "out")), made);
});

test("a changed source and a changed setting of the project are inspected again", () => {
    const { at, build } = project("changed");
    build();
    writeFileSync(join(at, "src/native/calc.cs"), calc.replace("value + 1", "1 + value"));
    assert.equal(build(), 1);
    assert.equal(build(), 0);
    const path = readdirSync(at).find(name => name.endsWith(".csproj"));
    const text = readFileSync(join(at, path), "utf8");
    writeFileSync(
        join(at, path),
        text.replace("</PropertyGroup>", "<DefineConstants>EXTRA</DefineConstants></PropertyGroup>"),
    );
    assert.equal(build(), 1);
    assert.equal(build(), 0);
});

test("a source that appears in the project is an input", () => {
    const { at, build } = project("appears");
    build();
    writeFileSync(join(at, "Later.cs"), "public static class Later { }\n");
    assert.equal(build(), 1);
    assert.equal(build(), 0);
});

test("a damaged entry, an entry of another format and a failed inspection are never used", () => {
    const { at, build } = project("damaged");
    build();
    const [path] = entries(at);
    const whole = readFileSync(path);
    const text = whole.toString("latin1");
    const digit = text.at(-1) === "0" ? "1" : "0";
    for (const wrong of [
        Buffer.alloc(0),
        whole.subarray(0, -1),
        Buffer.concat([whole.subarray(0, -1), Buffer.from(digit)]),
        Buffer.from(text.replace(/^[^\n]*/, "tsonic inspection 0"), "latin1"),
    ]) {
        writeFileSync(path, wrong);
        assert.equal(build(), 1);
        assert.deepEqual(readFileSync(path), whole);
    }
    writeFileSync(join(at, "src/native/calc.cs"), "public static class Calc { int }\n");
    assert.equal(build(1), 1);
    assert.equal(build(1), 1);
});
