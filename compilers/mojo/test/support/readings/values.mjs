import assert from "node:assert/strict";
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { limited, runMojo, scratch } from "../build.mjs";
import { started } from "../boundary.mjs";
import { write } from "../program.mjs";

const runtime = fileURLToPath(new URL("../../../dist/mojo", import.meta.url));
const platform = fileURLToPath(new URL("../../../../../libs/platform/mojo/src", import.meta.url));
const taskImports = `from native.loop import Executor
from tsonic_runtime.frame import taketask
from tsonic_types import closeframes
`;

const cases = [
    [
        "sum",
        `var values: List[Int32] = [-2, 3, 5]
print(sum(values))`,
        "8",
    ],
    [
        "run",
        `print(run(4, 3))
try:
    print(run(2, -1))
except failure:
    print(failure.text)`,
        "7\nclose",
    ],
    [
        "work",
        `try:
    work("path")
except failure:
    print(failure.text)`,
        "close",
    ],
    [
        "retire, Broker, Gate, Posts",
        `retire(Broker(Gate(), Posts(), 0), None, True)
print("retired")`,
        "retired",
    ],
    ["advance", "print(advance(3))", "5"],
    ["classify", "print(classify(2), classify(9))", "1 0"],
    [
        "score",
        `var xs: Array[Int32, 4] = [1, 20, 3, 4]
print(score(xs^))`,
        "8",
    ],
    [
        "surround",
        `var values: List[Int32] = [3, 4]
var xs = surround(values)
print(xs[0], xs[1], xs[2], xs[3])`,
        "0 3 4 9",
    ],
    [
        "collect",
        `var loop = Executor()
var task = collect(loop, 3)
print(taketask[Int32](task^.leave(), loop, closeframes))`,
        "3",
        taskImports,
    ],
    [
        "down",
        `var sequence = down(3)
var found = sequence^.next(None)
var at = found.take()
print(takeitem[Int32](at))
IntSequence(at).release(None)`,
        "3",
        "from tsonic_runtime.frame import takeitem\n",
    ],
    [
        "useFile",
        `useFile(1)
try:
    useFile(2)
except failure:
    print(failure.text)`,
        "close",
    ],
    [
        "change, File",
        `var dst = File(1)
try:
    change(dst, 7)
    print(dst.n)
finally:
    dst^.release()
var failing = File(2)
try:
    try:
        change(failing, 9)
    except failure:
        print(failure.text, failing.n)
finally:
    failing^.release()`,
        "7\nclose 9",
    ],
    ["readOrZero", "print(readOrZero())", "0"],
    [
        "f",
        `var loop = Executor()
var task = f(loop)
print(taketask[Int32](task^.leave(), loop, closeframes))`,
        "2",
        taskImports,
    ],
];

// Keep generated modules byte-for-byte intact. Only the caller and native
// fixture refer to the concrete sequence name of this isolated project.
export function runReading(number, files) {
    const [names, code, expected, extra = ""] = cases[number - 1];
    const folder = scratch("reading-" + number);
    for (const file of files) {
        write(folder, file.path, file.text);
    }
    const types = files.find(file => file.path === "tsonic_types.mojo");
    let imports = "from tsonic_program.app.entry import " + names + "\n" + extra;
    const boundary = files.some(file => file.text.includes("from boundary import started"));
    if (number === 10 || boundary) {
        const [sequence] = types.text.matchAll(/^struct (Sequence_[0-9a-f]+)\b/gm);
        if (boundary) {
            write(folder, "boundary.mojo", "from std.os import abort\n" + started(sequence[1]));
        }
        if (number === 10) {
            imports += "from tsonic_types import " + sequence[1] + " as IntSequence\n";
        }
    }
    // Only callers with uncaught Failure need a handler at the native boundary.
    const raises = [2, 4, 9, 10, 11, 12, 14].includes(number);
    const body = raises
        ? "try:\n    " + code.split("\n").join("\n    ") + '\nexcept:\n    print("unexpected failure")'
        : code;
    const main = imports + "\ndef main():\n    " + body.split("\n").join("\n    ") + "\n";
    write(folder, "main.mojo", main);
    copyFileSync(join(import.meta.dirname, "../frames.mojo"), join(folder, "support.mojo"));
    const object = join(folder, "blocks.o");
    const cc = limited("cc", ["-O2", "-c", join(import.meta.dirname, "../blocks.c"), "-o", object]);
    assert.equal(cc.code, 0, cc.errors);
    const args = ["-I", folder, "-I", runtime, "-I", platform, "-Xlinker", object];
    const result = runMojo(join(folder, "main.mojo"), args);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out.trimEnd(), expected);
    return result.out.trimEnd();
}
