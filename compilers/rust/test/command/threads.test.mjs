import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { temporaryDirectory } from "../support/temporary.mjs";
import { executable, writeProgram } from "./cli.mjs";

const condition = new URL("../../../../libs/test/contracts/classes/condition/use.ts", import.meta.url);

// A function that a scope runs on another thread arrives there as a job, written at the call or stored before.
const stored = `import { Atomic } from "common:atomic";
import { scope } from "common:threads";
import { Send } from "lang:capabilities";
export function main(): void {
    const count = new Atomic<uint32>(0);
    for (const more of [true, false]) {
        scope(group => {
            const job: () => void = more ? (): void => { count.fetchAdd(5); } : (): void => { count.fetchAdd(2); };
            group.spawn(move(job));
            const independent: (() => void) & Send = (): void => {};
            group.spawn(move(independent));
            group.spawn(() => { count.fetchAdd(1); });
        });
    }
    if (count.load() !== 9) throw new Error("jobs");
}
`;

const workers = `import { executor, scope, slot } from "common:threads";
import { Atomic } from "common:atomic";
function current(initial: uint32): uint32 {
    const local = slot<uint32>(executor, (): uint32 => initial);
    return local.value;
}
export function main(): void {
    const count = new Atomic<uint32>(0);
    const parent = slot<uint32>(executor, (): uint32 => 7);
    scope(group => {
        group.spawn((): void => { count.fetchAdd(1); });
        group.spawn((): void => {
            const local = slot<uint32>(executor, (): uint32 => 1);
            if (local.value !== 1) throw new Error("direct");
        });
        group.spawn((): void => {
            if (current(2) !== 2) throw new Error("helper");
        });
        group.spawn((): void => {
            if (current(3) !== 3) throw new Error("outer");
            scope(inner => {
                inner.spawn((): void => {
                    if (current(4) !== 4) throw new Error("nested");
                });
            });
            if (current(5) !== 3) throw new Error("outer after join");
        });
    });
    if (count.load() !== 1 || parent.value !== 7 || current(6) !== 7) throw new Error("parent");
}
`;

for (const [name, source] of [
    ["with direct, indirect and nested worker executors beside a plain job", workers],
    ["that wait for a condition", readFileSync(condition, "utf8")],
    ["that are stored before they are given away", stored],
]) {
    test("a scope runs functions " + name, async () => {
        const dir = temporaryDirectory("rust command threads ");
        writeProgram(dir, source);
        const run = (command, ...args) => execFileSync(command, args, { cwd: dir, encoding: "utf8", timeout: 180_000 });
        run(process.execPath, await executable(), "build");
        run("cargo", "run", "--offline", "--quiet");
    });
}
