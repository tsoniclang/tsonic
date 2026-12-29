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
    const alias = 'export { run as startLoop } from "./loop";';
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
    await write(at, { [module]: "export function startLoop(): void {}" });
    const wrong = await command(at, ["check"]);
    assert.equal(wrong.code, 1, wrong.errors);
    await write(at, { "tsonic.json": settings("absent"), [module]: alias });
    const missing = await command(at, ["check"]);
    assert.equal(missing.code, 1, missing.errors);
    assert.match(missing.errors, /FILE05/);
}
