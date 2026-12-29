// An omitted entry effect permits failure. Only a raising binding can actually take that edge.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { builtBy, placed } from "../support/command.mjs";

function program(name, declaration, native, statement) {
    const at = placed(name, "test/command/types", []);
    writeFileSync(
        join(at, "src/box.ts"),
        `import { attr, native } from "lang:attributes";
${declaration}
`,
    );
    writeFileSync(join(at, "src/box.mojo"), native);
    writeFileSync(
        join(at, "src/main.ts"),
        `import { Arc } from "common:arc";
import { probe } from "./box";
import { Atomic } from "lang:threads";
export async function main(): Task<void> {
    const calls = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    ${statement}
    if (calls.value.load() !== 0) throw new Error("count");
}
`,
    );
    const { code, errors } = builtBy(at);
    assert.equal(code, 0, errors);
}

const probe = 'native({ requires: "nothing", thread: "program" })';
const pending = `import { attr } from "lang:attributes";
attr(${probe});
export declare function probe(ms: uint32): Task<void>;`;
const start = `from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending

def probe(mut loop: Loop, ms: UInt32)`;

export function entryTests() {
    for (const folder of ["sample.a", "sample-a"]) {
        test("a nonraising Pending entry in " + folder, () => {
            program(
                folder,
                pending,
                start +
                    ` -> Pending[NoneType]:
    return loop.sleep(UInt64(ms) * 1_000_000)
`,
                "await probe(1);",
            );
        });
    }
    for (const throws of [false, true]) {
        test("a synchronous native entry with raises " + throws, () => {
            const body = throws ? ' raises -> UInt32:\n    raise Error("entry")' : " -> UInt32:\n    return n";
            program(
                "sync-" + throws,
                `import { attr } from "lang:attributes";
attr(${probe}); export declare function probe(n: uint32): uint32;`,
                "def probe(n: UInt32)" + body + "\n",
                `let caught = false;
    try { calls.value.store(probe(0)); } catch (e) { caught = e.message === "entry"; }
    if (caught !== ${throws}) throw new Error("wrong edge");`,
            );
        });
    }
    test("a native task can fail before giving a Pending value", () => {
        program(
            "pending-raises",
            pending,
            start +
                ` raises -> Pending[NoneType]:
    raise Error("entry")
`,
            `let caught = false;
    try {
        const task = probe(1);
        calls.value.store(1);
        await move(task);
    } catch (e) { caught = e.message === "entry"; }
    if (!caught) throw new Error("missed failure");`,
        );
    });
    test("a nonraising native constructor with a live owner", () => {
        program(
            "constructor-entry",
            `import { attr, native } from "lang:attributes";
attr(native({ category: "owner", release: "platform" }), { constructor: ${probe} });
export declare class probe { constructor(n: uint32); }`,
            `struct probe(Movable):
    var n: UInt32
    def __init__(out self, n: UInt32):
        self.n = n
`,
            "const value = new probe(1);",
        );
    });
}
