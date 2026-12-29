import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The same specifier exists in the project. Only the dependency of
// the selected wrapper supplies the private launch overloads.
export async function checkDriver(at, command, write) {
    const wrapper = "node_modules/compiler";
    const runtime = wrapper + "/node_modules/diagnostics";
    const settings = name => JSON.stringify({ main: "src/main.ts", targets: { x: { driver: name } } });
    const module = runtime + "/src/driver.ts";
    const frame = 'export { frame } from "./loop";';
    const alias = frame + 'export { run as startLoop } from "./loop";';
    await write(at, {
        "tsonic.json": settings("compiler"),
        "src/main.ts": "export function main(): void {}",
        "node_modules/diagnostics/package.json": JSON.stringify({ name: "diagnostics", version: "2.0.0" }),
        "node_modules/diagnostics/tsonic.json": JSON.stringify({ name: "reports:", targets: ["x"] }),
        "node_modules/diagnostics/src/driver.ts": "wrong installation",
        [wrapper + "/package.json"]: JSON.stringify({
            name: "compiler",
            version: "1.0.0",
            dependencies: { diagnostics: "1.0.0" },
        }),
        [runtime + "/package.json"]: JSON.stringify({ name: "diagnostics", version: "1.0.0" }),
        [runtime + "/tsonic.json"]: JSON.stringify({ name: "reports:", targets: ["x"] }),
        [module]: alias,
        [runtime + "/src/loop.ts"]: `
            import { once } from "lang:ownership";
            import { Send } from "lang:capabilities";
            type Action = () => void;
            type Rights = { stop: Action; wake: Action & Send };
            export function frame(poll: owned<() => boolean | null>, end: owned<Action>, independent: boolean): origins<Rights, never> {
                const wake: Action & Send = (): void => {};
                return { stop: (): void => {}, wake: move(wake) };
            }
            export function run(job: owned<once<() => void>>): void { job(); }
            export function run(job: owned<once<() => Task<void>>>): void {}
        `,
    });
    for (const [keyword, result, expected] of [
        ["", "void", "unused"],
        ["async ", "Task<void>", "selected"],
    ]) {
        await write(at, { "src/main.ts": `export ${keyword}function main(): ${result} {}` });
        const built = await command(at, ["build"]);
        assert.equal(built.code, 0, built.errors);
        assert.equal(await readFile(join(at, "out/x/driver.txt"), "utf8"), expected);
    }
    await write(at, { [module]: frame + "export function startLoop(): void {}" });
    const wrong = await command(at, ["check"]);
    assert.equal(wrong.code, 1, wrong.errors);
    await write(at, { "tsonic.json": settings("absent"), [module]: alias });
    const missing = await command(at, ["check"]);
    assert.equal(missing.code, 1, missing.errors);
    assert.match(missing.errors, /FILE05/);
}

// The native declaration of Get(int*) needs a type that the application never imports.
export async function checkSourceType(at, command, write) {
    const wrapper = "node_modules/compiler";
    const dependency = wrapper + "/node_modules/types";
    const types = JSON.stringify({ name: "types:", targets: ["x"] });
    const platform = dependency + "/node_modules/platform";
    const settings = name => JSON.stringify({ main: "src/main.ts", targets: { x: { types: name } } });
    const main = 'import { Get } from "lib:raw"; export function main(): void {}';
    const module = dependency + "/src/pointer.ts";
    const alias = 'export { Address as Pointer } from "./address";';
    await write(at, {
        "tsonic.json": settings("compiler"),
        "src/main.ts": main,
        [wrapper + "/package.json"]: JSON.stringify({
            name: "compiler",
            version: "1.0.0",
            dependencies: { types: "1.0.0" },
        }),
        [dependency + "/package.json"]: JSON.stringify({
            name: "types",
            version: "1.0.0",
            dependencies: { platform: "1.0.0" },
        }),
        [platform + "/package.json"]: JSON.stringify({ name: "platform", version: "1.0.0" }),
        [platform + "/tsonic.json"]: JSON.stringify({ name: "platform:", targets: ["x"] }),
        [dependency + "/tsonic.json"]: types,
        [module]: alias,
        [dependency + "/src/address.ts"]: 'export { Address } from "platform:address";',
        [platform + "/src/address.ts"]: `
            import { Plain, Copy, ThreadBound } from "lang:capabilities";
            import { attr, native } from "lang:attributes";
            attr(native({ category: "handle", identity: true, runtime: "pointer.Pointer",
                types: [{ storage: "absent", takes: "any" }] }));
            export declare class Address<T extends Plain> implements Copy, ThreadBound {}
        `,
    });
    const check = async () => {
        const built = await command(at, ["build"]);
        assert.equal(built.code, 0, built.errors);
        const modules = await readFile(join(at, "out/x/modules.txt"), "utf8");
        assert.match(modules, /platform\/src\/address\.ts/);
        await assert.rejects(readFile(join(at, "out/x/driver.txt")), { code: "ENOENT" });
    };
    await check();
    await write(at, {
        "package.json": JSON.stringify({ dependencies: { types: "2.0.0" } }),
        "node_modules/types/package.json": JSON.stringify({ name: "types", version: "2.0.0" }),
        "node_modules/types/tsonic.json": types,
        "node_modules/types/src/pointer.ts": "export function ordinary(): void {}",
    });
    await check();
    await write(at, { "src/main.ts": 'import { ordinary } from "types:pointer"; ' + main });
    await check();
    await write(at, { [module]: 'export { Address } from "./address";' });
    const wrong = await command(at, ["check"]);
    assert.equal(wrong.code, 1, wrong.errors);
    assert.match(wrong.errors, /IN10.*LINK03.*Pointer/);
    await write(at, { [module]: alias, "tsonic.json": settings("absent") });
    const missing = await command(at, ["check"]);
    assert.equal(missing.code, 1, missing.errors);
    assert.match(missing.errors, /FILE05/);
}
