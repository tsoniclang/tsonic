// The store of the inspected Mojo packages: when a command runs `mojo doc`, and when it does not.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { placed, run } from "../support/command.mjs";

const main = `import { unsafe } from "lang:unsafe";
import { atol } from "std.collections.string";
import { grown } from "./native/calc.mojo";
export function main(): void {
    if (unsafe(() => grown(3)) !== 4 || atol("7") !== 7) {
        throw new Error("calc");
    }
}
`;
const calc = "from .base import step\n\n\ndef grown(value: Int32) -> Int32:\n    return value + step()\n";
const store = at => join(at, "node_modules/.cache/tsonic/mojo");
const files = at =>
    readdirSync(at, { recursive: true })
        .map(name => join(at, name))
        .filter(path => statSync(path, { throwIfNoEntry: false })?.isFile())
        .sort();
const contents = at => files(at).map(path => [path, readFileSync(path, "utf8")]);

// An application with a source package of two modules. Its Mojo writes down each inspection.
function application(name) {
    const at = placed("store-" + name, "test/command/hello", []);
    mkdirSync(join(at, "src/native"));
    writeFileSync(join(at, "src/native/__init__.mojo"), "");
    writeFileSync(join(at, "src/native/calc.mojo"), calc);
    writeFileSync(join(at, "src/native/base.mojo"), "def step() -> Int32:\n    return 1\n");
    writeFileSync(join(at, "src/main.ts"), main);
    const program = join(at, ".pixi/envs/default/bin/mojo");
    const log = join(at, "inspected.txt");
    const [first, ...rest] = readFileSync(program, "utf8").split("\n");
    writeFileSync(program, [first, `[ "$1" = doc ] && echo "$@" >> "${log}"`, ...rest].join("\n"));
    writeFileSync(log, "");
    // The last word of each inspection since the previous question.
    const inspected = () => {
        const lines = readFileSync(log, "utf8").split("\n").filter(Boolean);
        writeFileSync(log, "");
        return lines.map(line => line.split("/").at(-1)).sort();
    };
    const build = () => {
        const made = run(at, "build");
        assert.equal(made.code, 0, made.errors);
        return inspected();
    };
    return { at, build, inspected };
}

test("the second build inspects nothing and gives the same bytes, and any part of the store can go", () => {
    const { at, build } = application("second");
    const first = build();
    assert.ok(first.includes("std.mojoc") && first.includes("calc.mojo"), first.join(" "));
    const made = contents(join(at, "out"));
    assert.deepEqual(build(), []);
    assert.deepEqual(contents(join(at, "out")), made);
    rmSync(join(store(at), "calc.mojo"), { recursive: true });
    assert.deepEqual(build(), ["calc.mojo"]);
    assert.deepEqual(contents(join(at, "out")), made);
});

test("a changed module of the package and a changed variable of Mojo are inspected again", () => {
    const { at, build } = application("changed");
    build();
    writeFileSync(join(at, "src/native/base.mojo"), "def step() -> Int32:\n    return 2 - 1\n");
    assert.deepEqual(build(), ["calc.mojo"]);
    process.env.MODULAR_TSONIC_TEST = "1";
    try {
        assert.ok(build().includes("std.mojoc"));
        assert.deepEqual(build(), []);
    } finally {
        delete process.env.MODULAR_TSONIC_TEST;
    }
});

test("a module that appears where an import can find it is an input", () => {
    const { at, build } = application("appears");
    build();
    writeFileSync(join(at, "src/native/later.mojo"), "def later():\n    pass\n");
    assert.deepEqual(build(), ["calc.mojo"]);
    // Mojo looks for packages in the folder of the project too.
    writeFileSync(join(at, "base.mojo"), "def step() -> Int64:\n    return 1\n");
    assert.ok(build().includes("calc.mojo"));
    assert.deepEqual(build(), []);
});

test("a damaged entry, an entry of another format and a failed inspection are never used", () => {
    const { at, build, inspected } = application("damaged");
    build();
    const [path] = files(join(store(at), "calc.mojo"));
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
        assert.deepEqual(build(), ["calc.mojo"]);
        assert.deepEqual(readFileSync(path), whole);
    }
    writeFileSync(join(at, "src/native/calc.mojo"), "def grown(\n");
    assert.notEqual(run(at, "build").code, 0);
    inspected();
    assert.notEqual(run(at, "build").code, 0);
    assert.deepEqual(inspected(), ["calc.mojo"]);
    writeFileSync(join(at, "src/native/calc.mojo"), calc);
    build();
    assert.equal(existsSync(path), true);
});
