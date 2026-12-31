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

for (const [name, source] of [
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
