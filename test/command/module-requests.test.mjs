import { application, moduleSource } from "../support/project.mjs";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

function project(declaration, rules, main) {
    const cwd = mkdtempSync(join(tmpdir(), "clr module "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/ops.ts"), declaration);
    writeFileSync(join(cwd, "src/ops.rules.json"), JSON.stringify(rules));
    writeFileSync(join(cwd, "src/main.ts"), main);
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
    const tool = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const build = spawnSync(process.execPath, [tool, "build"], {cwd, timeout: 60000, encoding: "utf8"});
    return {cwd, status: build.status, output: build.stderr + build.stdout};
}

function operation(name, inputs = [{}]) {
    return {foreign: {module: "System", name}, inputs, requires: "nothing", thread: "any", fails: false, reenters: false};
}

test("CLR module calls bind a renamed member and an exact overload without an adjacent source", () => {
    const result = project(`
export declare function root(value: float64): float64;
export declare function absolute(value: int32): int32;`,
    {root: operation("Math.Sqrt"), absolute: {...operation("Math.Abs"), fails: true}},
    `import { root, absolute } from "./ops";
export function main(): void {
    if (root(81.0) !== 9.0 || absolute(-5) !== 5) throw new Error("projection");
}`);
    assert.equal(result.status, 0, result.output);
    assert.match(moduleSource(result.cwd), /global::@System\.@Math\.@Sqrt/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd: result.cwd, timeout: 60000});
});

test("CLR module validation checks unused requests in declaration order", () => {
    for (const [name, input, result, rule] of [
        ["Math.DoesNotExist", "float64", "float64"],
        ["Math.Sqrt", "int32", "float64"],
        ["Math.Sqrt", "float64", "int64"],
        ["Math.Sqrt", "mut<float64>", "float64", [{escapes: "no", writes: ["replace", "none"]}]],
        ["Math.Sqrt()", "float64", "float64"]
    ]) {
        const built = project(`export declare function unused(value: ${input}): ${result};`,
            {unused: operation(name, rule)}, 'import { unused } from "./ops"; export function main(): void {}');
        assert.equal(built.status, 1, built.output);
        assert.match(built.output, /ops\.ts:1:\d+ CSHARP_LINK/, built.output);
        assert.ok(built.output.includes(name), built.output);
    }
});

test("CLR module identity uses the actual imported type and rejects a local lookalike", () => {
    const main = 'import { convert } from "./ops"; export function main(): void {}';
    for (const imported of [true, false]) {
        const head = imported ? 'import { Guid } from "System";' : 'export class Guid implements ImplicitlyCopyable {}';
        const built = project(head + '\nexport declare function convert(value: string): Guid;',
            {convert: {...operation("Guid.Parse", [{escapes: "no"}]), fails: true}}, main);
        assert.equal(built.status, imported ? 0 : 1, built.output);
        if (!imported) assert.match(built.output, /CSHARP_LINK/, built.output);
    }
});

test("CLR module fixes a concrete specialization and checks the open declaration", () => {
    const op = operation("Array.Empty", []);
    const result = project(`import { ClrArray } from "System";
export declare function empty(): ClrArray<int32>;
export declare function other<T extends int32 | float64>(): ClrArray<T>;`,
        {empty: op, other: {...op, types: [{takes:"any"}]}},
        `import { empty, other } from "./ops";
import { Array } from "System";
export function main(): void {
    if (empty().length() !== 0 || other<float64>().length() !== 0 || Array.Empty<int32>().length() !== 0) {
        throw new Error("specialization");
    }
}`);
    assert.equal(result.status, 0, result.output);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd: result.cwd, timeout: 60000});
    const broad = project(`import { ClrArray } from "System";
export declare function other<T extends Plain>(): ClrArray<T>;`,
        {other: {...op, types: [{takes:"any"}]}}, 'import { other } from "./ops"; export function main(): void {}');
    assert.equal(broad.status, 1, broad.output);
    assert.match(broad.output, /CSHARP_LINK/, broad.output);
});

test("CLR module selects distinct overload identities", () => {
    const source = `export declare function normalized(value: int32): int32;
export declare function normalized(value: float64): float64;`;
    const op = {...operation("Math.Abs"), fails: true};
    const built = project(source, {"normalized(int32)":op, "normalized(float64)":op},
        `import { normalized } from "./ops";
export function main(): void {
    if (normalized(int32(-3)) !== 3 || normalized(float64(-2.5)) !== 2.5) throw new Error("overload");
}`);
    assert.equal(built.status, 0, built.output);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd: built.cwd, timeout: 60000});
});


test("CLR module diagnoses the first bad declaration even when neither is called", () => {
    const result = project(`export declare function first(x: owned<float64>): float64;
export declare function second(x: float64): float64;`,
        {first: operation("Math.Sqrt"), second: operation("Math.Absent")},
        'import { second, first } from "./ops"; export function main(): void {}');
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /ops\.ts:1:\d+ CSHARP_LINK .*Math\.Sqrt/);
    assert.doesNotMatch(result.output, /Math\.Absent/);
});
