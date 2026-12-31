import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { engine } from "../support/adapter.mjs";

const api = await engine();
const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? resolve("runtime");

function compile(source, library = null) {
    const project = api.createProject(true);
    api.limitSource(project, 2, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "main.ts", Buffer.from(source));
    if (library !== null) {
        api.addModule(project, "app", "operations.ts", Buffer.from(library));
    }
    api.addRoot(project, "app", "main.ts");
    const checked = api.checkSource(project);
    assert.equal(checked.issue, null);
    assert.equal(checked.limit, null);
    assert.deepEqual(checked.diagnostics, []);
    assert.ok(checked.assembly);
    const output = api.emitCSharp(checked.assembly, api.createOptions());
    assert.equal(output.diagnostic, null);
    assert.ok(output.project);
    return output.project;
}

function run(output) {
    const cwd = temporaryDirectory("csharp-entry-");
    const destination = name => {
        const path = join(cwd, name);
        mkdirSync(dirname(path), { recursive: true });
        return path;
    };
    for (const { path, text } of output.files) {
        writeFileSync(destination(path), text);
    }
    for (const name of output.runtime) {
        copyFileSync(join(runtime, name), destination("runtime/" + name));
    }
    writeFileSync(
        destination("Entry.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
`,
    );
    const options = { cwd, encoding: "utf8", timeout: 60000 };
    const build = spawnSync(
        "dotnet",
        ["build", "Entry.csproj", "--disable-build-servers", "-m:1", "--nologo"],
        options,
    );
    assert.ifError(build.error);
    assert.equal(build.status, 0, build.stdout + build.stderr);
    const result = spawnSync("dotnet", ["bin/Debug/net11.0/Entry.dll"], options);
    assert.ifError(result.error);
    return result;
}

test("finite decimals preserve signed zero and the selected width", () => {
    const project = compile(`function fraction(): float64 { return 1.5; }
function negative(): float64 { return -0.0; }
function single(): float32 { return 0.1; }
function small(): float32 { return 1.40129846e-45; }
function smallest(): float64 { return 4.94e-324; }
function largest(): float64 { return 1.7976931348623157e308; }
export function main(): void {
    if (fraction() * 2.0 !== 3.0 || 1.0 / negative() >= 0.0) throw new Error("sign");
    if (float64(single()) <= 0.1 || small() <= 0.0 || smallest() <= 0.0) throw new Error("rounding");
    if (largest() / largest() !== 1.0) throw new Error("range");
}`);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /\b1\.5\b/);
    assert.doesNotMatch(code, /BitConverter\.UInt(?:32BitsToSingle|64BitsToDouble)/);
    succeeds(project);
});

for (const expected of [42, 41]) {
    test(`synchronous main comparing twice(21) to ${expected} runs without a driver`, () => {
        const project = compile(`function twice(n: int32): int32 { return n + n; }

export function main(): void {
    if (twice(21) !== ${expected}) {
        throw new Error("answer");
    }
}
`);
        const result = run(project);
        assert.equal(result.status, expected === 42 ? 0 : 1, result.stderr);
        assert.equal(result.stdout, "");
        assert.equal(result.stderr, expected === 42 ? "" : "Error: answer\n    at main.ts:5:9\n");
    });
}

function succeeds(output) {
    const result = run(output);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
}

const contracts = new URL("../../../shared/test/cases/corpus/public-contracts/", import.meta.url);
for (const [name, check] of [
    ["orders/exchange", "run(3) !== 38 || run(4) !== 33"],
    ["storage/slide-and-transfer", "run(4) !== 1234 || run(0) !== 0"],
]) {
    test("closed machine operations from source " + name, () => {
        const library = readFileSync(new URL(name + ".ts", contracts), "utf8");
        succeeds(
            compile(
                `import { run } from "./operations.js";
export function main(): void {
    if (${check}) { throw new Error("unexpected machine result"); }
}
`,
                library,
            ),
        );
    });
}

test("repeated interior reads and replacements keep the same cell", () => {
    const source = new URL("../../../../libs/test/contracts/classes/cell/independent.ts", import.meta.url);
    succeeds(compile(readFileSync(source, "utf8")));
});

test("a read argument refers to the caller's word through an ordinary function", () => {
    succeeds(
        compile(`import { Word, init, compareExchange, load } from "lang:atomic";
function update(word: Word<uint32>): uint32 {
    return compareExchange<uint32, 4, 1>(word, 3, 8);
}
export function main(): void {
    const word = init<uint32>(3);
    if (update(word) !== 3 || load<uint32, 1>(word) !== 8) {
        throw new Error("updated a copy");
    }
}
`),
    );
});

test("a dense constant initializes its backing array without a chain of calls", () => {
    const values = Array.from({ length: 256 }, (_, i) => i).join(", ");
    const project = compile(`const table: uint32[] = [${values}];
export function main(): void {
    if (table[0] !== 0 || table[255] !== 255) { throw new Error("table"); }
}
`);
    const source = project.files.map(file => file.text).join("\n");
    const elements = Array.from({ length: 256 }, (_, i) => `${i}U`).join(", ");
    assert.ok(source.includes(`.Adopt([${elements}])`));
    assert.doesNotMatch(source, /\.Initial\(/);
    succeeds(project);
});

test("a closure capturing a function without an end uses a matching environment", () => {
    succeeds(
        compile(`function one(): int32 { return 1; }
function wrap(inner: owned<() => int32>): () => int32 {
    return move(() => {
        const keep: borrow<() => int32> = inner;
        return 2;
    });
}
export function main(): void {
    let f: () => int32 = one;
    for (let i: int32 = 0; i < 4; i += 1) { f = wrap(move(f)); }
    if (f() !== 2) { throw new Error("closure"); }
}
`),
    );
});

test("text joins preserve the scalar kind across constants and arguments", () => {
    succeeds(
        compile(`function format(c: char, n: uint32): string {
    return \`\${char(98)}\${c}\${n}\`;
}
export function main(): void {
    if (format(char(0x1F332), 98) !== "b🌲98") { throw new Error("character"); }
}
`),
    );
});
