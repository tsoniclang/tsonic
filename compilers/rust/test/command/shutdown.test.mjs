import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { heap } from "../support/build.mjs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { executable, writeProgram } from "./cli.mjs";

// The release of a parent's result needs the executor, so its slot holds a clone of it while the executor holds the slot.
// The children wait, are ready, or hold a value with an end of its own, and nobody claims any of them.
const source = `import { drop } from "lang:classes";
import { Wake } from "common:tasks/completion";
async function ready(): Task<void> {}
async function turn(before: owned<Task<void>>): Task<void> { await move(before); }
class Holder {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Holder>): void { const task = turn(ready()); }
}
async function child(gate: owned<Wake | null>): Task<Holder> {
    if (gate !== null) await gate.wait();
    return new Holder(1);
}
async function parent(first: owned<Wake | null>, second: owned<Wake | null>): Task<Task<Holder>> {
    if (first !== null) await first.wait();
    return child(move(second));
}
function woken(): Wake {
    const wake = new Wake();
    wake.wake();
    return move(wake);
}
export function main(): void {
    parent(null, null);
    parent(null, new Wake());
    parent(woken(), null);
    parent(woken(), new Wake());
}
`;

test("a program that ends with unclaimed tasks inside of tasks returns every block", async () => {
    const dir = temporaryDirectory("rust command shutdown ");
    writeProgram(dir, source);
    const run = (command, ...args) => execFileSync(command, args, { cwd: dir, encoding: "utf8", timeout: 180_000 });
    run(process.execPath, await executable(), "build");
    const root = join(dir, "out/rust/main.rs");
    const text = readFileSync(root, "utf8");
    const entry = "fn main() -> std::process::ExitCode {";
    assert.equal(text.split(entry).length, 2);
    const counted = `${heap.split("\n")[0]}
fn main() {
    let run = || assert_eq!(program(), std::process::ExitCode::SUCCESS);
    run();
    heap::measure(run);
}
`;
    writeFileSync(root, text.replace(entry, entry.replace("main", "program")) + counted);
    run("cargo", "run", "--offline", "--quiet");
});
