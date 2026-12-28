import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The driver depends on selected work. Its post entry is re-exported from a helper.
export async function checkDriver(at, command, write, settings, { file, second, manifest }) {
    const names = { module: "reports:driver", enter: "start", stop: "halt", port: "sendTo", post: "signal", run: "drive" };
    const path = second + "/src/driver.ts";
    const source = `
        import { Mail } from "./posts";
        export { publish as signal } from "./posts";
        export function start(resume: owned<() => boolean>, end: owned<() => void>, main: boolean, independent: boolean): uint64 { return 1; }
        export function halt(id: uint64): void {}
        export function sendTo(): Mail { return new Mail(); }
        export function drive(): int32 { return 0; }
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
    async function check(main, expected) {
        await write(at, { "src/main.ts": main });
        const built = await command(at, ["build"]);
        assert.equal(built.code, 0, built.errors);
        assert.equal(await readFile(join(at, "out/x/loop.txt"), "utf8"), expected);
    }
    await check("async function dormant(): Task<void> {} export function main(): void {}", "unused");
    await check("export async function main(): Task<void> {}", "private");
    await check("async function turn(): Task<void> {} export function main(): void { turn(); }", "private");
    await check("export function main(): void {}", "unused");
    for (const invalid of [
        { [file]: manifest(undefined) },
        { [file]: manifest({ ...names, post: "publish" }) },
        { [file]: manifest({ ...names, post: names.stop }) },
        { [file]: manifest({ ...names, module: "wrong:driver" }) },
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
