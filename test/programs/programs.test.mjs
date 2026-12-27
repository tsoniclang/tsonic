import assert from "node:assert/strict";
import { emit } from "../output/source.mjs";
import test from "node:test";
import { application, build, execute } from "../support/build.mjs";
import { shared } from "../support/adapter.mjs";
import { assertFailure, compile, example, runProgram } from "../support/program.mjs";

test("loan in a field, reverse hooks and failure across two calls", () => {
    const folder = example();
    for (const release of [false, true]) {
        const executable = build(folder, release);
        assertFailure(execute(folder, executable, []));
    }
});

test("a generic arm may collapse onto a named arm after a null test", () => {
    const folder = compile(`
class K { n:int32; constructor(n:int32){this.n=n;} }
class Other {}
function f<T>(b: owned<T | K | null>): T | K | null {
    if (b === null) return null;
    return move(b);
}
export function main(): void {
    const a = f<K>(new K(42));
    const b = f<Other>(new K(17));
    const c = f<K>(null);
    if (a === null || a.n !== 42) throw new Error("collapsed");
    if (!is<K>(b) || b.n !== 17) throw new Error("distinct");
    if (c !== null) throw new Error("absence");
}`);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("empty cleanup still distinguishes break from continue", () => {
    const { project, diagnostic } = emit(`
function rounds(stop: boolean): int32 {
    let i: int32 = 0;
    while (i < 3) {
        i += 1;
        if (stop) break;
        else continue;
    }
    return i;
}
export function main(): void {
    if (rounds(true) !== 1 || rounds(false) !== 3) throw new Error("destination");
}`, true);
    assert.equal(diagnostic, null);
    function run(input) {
        const folder = application(input);
        return execute(folder, build(folder, false), []);
    }
    const good = run(project);
    assert.equal(good.status, 0, good.stderr);
    let changes = 0;
    const files = project.files.map(file => ({
        ...file,
        text: file.text.replace(/break 'step(\d+);/g, (_, label) => {
            changes++;
            return "break 'outer" + label + ";";
        }),
    }));
    assert.equal(changes, 1);
    const bad = run({ ...project, files });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /^Error: destination$/m);
});

const { applications, runApplication } = await shared("../applications/run.mjs");
for (const name of applications) {
    test("shared application " + name, () => runApplication(name, runProgram));
}
