import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The driver depends on selected work. Its post entry is re-exported from a helper.
export async function checkDriver(at, command, write, settings, { file, second, manifest }) {
    const names = { module: "reports:driver", enter: "start", stop: "halt", port: "sendTo", post: "signal", run: "drive",
        current: "running", subscribe: "listen", cancel: "retire", microtask: "queue", uncaught: "report", worker: "expectPost" };
    const path = second + "/src/driver.ts";
    const source = `
        import { Mail } from "./posts";
        export { publish as signal } from "./posts";
        export function start(resume: owned<() => boolean>, end: owned<() => void>, main: boolean, independent: boolean): uint64 { return 1; }
        export function halt(id: uint64): void {}
        export function sendTo(): Mail { return new Mail(); }
        export function drive(): int32 { return 0; }
        type Deliver = (error: owned<Error | null>) => void;
        type Register = (resume: owned<Deliver>) => void;
        type Poll = () => boolean;
        export function running(): uint64 { return 1; }
        export function listen(register: owned<Register>, detach: owned<() => void>,
            referenced: owned<Poll | null>, deliver: owned<Deliver>): uint64 { return 2; }
        export function retire(ticket: uint64): void {}
        export function queue(action: owned<() => void>): void {}
        export function report(error: owned<Error>): void {}
        export function expectPost(): void {}
    `;
    const posts = `
        export class Mail implements Copyable { constructor() {} }
        export class Another implements Copyable { constructor() {} }
        export function publish(port: Mail, id: uint64): void {}
    `;
    const post = second + "/src/posts.ts";
    await write(at, {
        "tsonic.json": JSON.stringify({ ...settings, targets: { x: { executor: "compiler" } } }),
        [file]: manifest(names), [path]: source, [post]: posts,
    });
    async function check(main, expected, operations = "") {
        await write(at, { "src/main.ts": main });
        const built = await command(at, ["build"]);
        assert.equal(built.code, 0, built.errors);
        assert.equal(await readFile(join(at, "out/x/loop.txt"), "utf8"), expected);
        assert.equal(await readFile(join(at, "out/x/operations.txt"), "utf8"), operations);
    }
    await check("async function dormant(): Task<void> {} export function main(): void {}", "unused");
    await check("export async function main(): Task<void> {}", "private");
    await check("async function turn(): Task<void> {} export function main(): void { turn(); }", "private");
    const task = { thread: "program", requires: "nothing", fails: true, reenters: true };
    const later = { keeps: true, calls: ["later"], accepts: "native" };
    await write(at, {
        "src/waits.ts": `
            type Register = (resume: owned<(error: owned<Error | null>) => void>) => void;
            export declare function wait(register: owned<Register>, detach: owned<() => void>): Task<void>;
            export declare function spawn<I extends Sendable, T extends Sendable>(
                input: owned<I>, operation: owned<(input: owned<I>) => T>): Task<T>;
            export declare function send(action: owned<() => void>): void;
            export declare function warn(error: owned<Error>): void;`,
        "src/waits.rules.json": JSON.stringify({
            wait: { ...task, runtime: "task.suspend", failslater: true, failsclose: true,
                inputs: [{ keeps: false, calls: ["during"], accepts: "native" }, later] },
            spawn: { ...task, runtime: "task.spawn", thread: "any", failslater: true, failsclose: true, reenters: false,
                types: [{ takes: "any" }, { takes: "any" }],
                inputs: [{ keeps: true }, { keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }] },
            send: { ...task, runtime: "task.microtask", reenters: false, inputs: [later] },
            warn: { ...task, runtime: "task.uncaught", fails: false, inputs: [{ keeps: true }] }
        })
    });
    await check(`import { wait } from "./waits";
        export function main(): Task<void> {
            return wait((done: owned<(error: owned<Error | null>) => void>): void => { done(null); }, (): void => {});
        }`, "private", "CSXD");
    await check(`import { spawn } from "./waits";
        export async function main(): Task<void> {
            await spawn<int32, int32>(1, (input: owned<int32>): int32 => input);
        }`, "private", "CW");
    await check('import { send } from "./waits"; export function main(): void { send((): void => {}); }', "private", "M");
    await check('import { warn } from "./waits"; export function main(): void { warn(new Error("err")); }', "private", "U");
    await check('import { queue } from "reports:driver"; export function main(): void { queue((): void => {}); }', "private", "M");
    await check("export function main(): void {}", "unused");
    for (const invalid of [
        { [file]: manifest(undefined) },
        { [file]: manifest({ ...names, post: "publish" }) },
        { [file]: manifest({ ...names, post: names.stop }) },
        { [file]: manifest({ ...names, module: "wrong:driver" }) },
        { [file]: manifest({ ...names, cancel: names.stop }) },
        { [file]: manifest({ ...names, current: "absent" }) },
        { [file]: manifest({ ...names, worker: names.stop }) },
        { [file]: manifest({ ...names, worker: undefined }) },
        { [path]: source.replace("expectPost(): void {}", "expectPost(): uint64 { return 1; }") },
        { [path]: source.replace("expectPost()", "expectPost(ticket: uint64)") },
        { [path]: source.replace("running(): uint64", "running(): uint32") },
        { [path]: source.replace("owned<Poll | null>", "owned<Poll>") },
        { [path]: source.replace("resume: owned<Deliver>", "resume: Deliver") },
        { [path]: source.replace("deliver: owned<Deliver>", "deliver: owned<() => void>") },
        { [path]: source.replace("retire(ticket: uint64)", "retire(ticket: int64)") },
        { [path]: source.replace("queue(action: owned<() => void>)", "queue(action: () => void)") },
        { [path]: source.replace("report(error: owned<Error>)", "report(error: Error)") },
        { [path]: source.replace("owned<() => boolean>", "() => boolean") },
        { [path]: source.replace("owned<() => void>", "owned<() => int32>") },
        { [path]: source.replace("drive()", "drive(offer: owned<(error: Error, task: boolean) => boolean>)") },
        { [path]: source.replace("main: boolean", "main: int32") },
        { [path]: source.replace("): uint64", "): uint32") },
        { [path]: source.replace("halt(id: uint64)", "halt(id: int64)") },
        { [path]: source.replace("): int32", "): uint32") },
        { [post]: posts.replace("port: Mail", "port: Another") },
        { [post]: posts.replace("id: uint64", "id: uint32") },
    ]) {
        await write(at, { [file]: manifest(names), [path]: source, [post]: posts, ...invalid });
        const result = await command(at, ["check"]);
        assert.equal(result.code, 1, result.errors || JSON.stringify(invalid));
        assert.match(result.errors, /FILE05/);
    }
    await write(at, { "tsonic.json": JSON.stringify(settings), [file]: manifest(undefined), [post]: posts });
}
