import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSource, type SourceProject } from "@tsonic/host";
import { accepted, entry, environment, project, rejected } from "./project.ts";

test("explicit roots ignore unrelated files and config; an empty root set stays empty", () => {
    const input = project("export const ok = true;");
    input.files.set("/src/ignored.ts", "const bad: string = 1;");
    input.files.set("/src/tsconfig.json", "not valid json");
    const program = accepted(input);
    assert.ok(program.getSourceFile(entry) !== undefined);
    assert.ok(program.getSourceFile("/src/ignored.ts") === undefined);
    assert.ok(accepted({ ...input, rootFiles: [] }).getSourceFile(entry) === undefined);
});

test("config inheritance controls checking and resolves actual imports", () => {
    const configFileName = "/src/tsconfig.json";
    const files = new Map([
        [configFileName, JSON.stringify({ extends: "./base.json", files: ["main.ts"] })],
        [entry, 'import { id } from "./lib"; export const n: number = id(2);'],
        ["/src/lib.d.ts", "export declare function id<T>(value: T): T;"],
    ]);
    const input = { ...environment, mode: "config", files, configFileName } satisfies SourceProject;
    assert.ok(rejected(input).some(issue => issue.code === 5083));
    files.set("/src/base.json", JSON.stringify({ compilerOptions: { strict: true, noCheck: false } }));
    const program = accepted(input);
    const declarations = program.getSourceFile("/src/lib.d.ts");
    assert.ok(declarations !== undefined && program.ast.isDeclarationFile(declarations));
    files.set("/src/base.json", JSON.stringify({ compilerOptions: { strict: true, noCheck: true } }));
    assert.ok(rejected(input).some(issue => issue.code === 100001));
    files.set(configFileName, "bad");
    assert.ok(rejected(input).some(issue => issue.code === 1005 && issue.file !== undefined));
    files.delete(configFileName);
    const missing = checkSource(input);
    assert.ok(missing.kind === "invalid-request" && missing.field === "configFileName");
});

test("case policy and package declarations are resolved by the compiler", () => {
    const input = project('import { value } from "sample"; export const count: number = value;');
    const base = "/src/node_modules/sample/";
    input.files.set(base + "package.json", JSON.stringify({ name: "sample", version: "1.0.0", types: "api.d.ts" }));
    input.files.set(base + "Api.d.ts", "export declare const value: number;");
    assert.ok(rejected(input).some(issue => issue.code === 2307));
    const checked = accepted({ ...input, useCaseSensitiveFileNames: false });
    assert.ok(checked.getSourceFile(base + "Api.d.ts") !== undefined);
    input.files.delete(base + "Api.d.ts");
    assert.ok(rejected({ ...input, useCaseSensitiveFileNames: false }).some(issue => issue.code === 2307));
});

test("selected libraries keep their source identity and resolve siblings from their actual directory", () => {
    const input = project("export const answer: number = selected;");
    const library = "/profiles/core/index.d.ts";
    const sibling = "/profiles/core/values.d.ts";
    const names = ["Boolean", "Number", "String", "Function", "Object", "RegExp", "IArguments",
        "NewableFunction", "CallableFunction"];
    const text = [
        '/// <reference path="./values.d.ts" />',
        "interface Array<T> { length: number; }",
        ...names.map(name => "interface " + name + " {}"),
    ].join("\n");
    input.files.set(library, text);
    input.files.set(sibling, "declare const selected: number;");
    input.files.set("/src/values.d.ts", "declare const selected: string;");
    const request = { ...input, environment: { ...input.environment, libraryFiles: new Map([["lib.es5.d.ts", library]]) } };
    const program = accepted(request);
    const file = program.getSourceFile(library);
    if (!file) assert.fail("Missing selected library");
    assert.equal(program.ast.getSourceText(file), text);
    assert.ok(program.getSourceFileQueries(file).sourceFile === file);
    assert.ok(program.getSourceFile(sibling) !== undefined);
    assert.ok(program.getSourceFile("/src/values.d.ts") === undefined);

    input.files.set(sibling, "declare const selected: string;");
    assert.ok(rejected(request).some(issue => issue.code === 2322 && issue.fileName === entry));
});

test("explicitly empty selected libraries do not fall back to bundled definitions", () => {
    const input = project("export const n = 1;");
    const errors = rejected({ ...input, environment: { ...input.environment, libraryFiles: new Map() } });
    assert.ok(errors.some(issue => issue.code === 2726));
    assert.ok(accepted(input).getSourceFile(entry) !== undefined);
});

test("configuration includes and excludes enumerate the in-memory tree only", () => {
    const configFileName = "/src/tsconfig.json";
    const files = new Map([
        [configFileName, JSON.stringify({ compilerOptions: { strict: true }, include: ["lib/**/*.ts"], exclude: ["lib/skip"] })],
        ["/src/lib/deep/main.ts", "const invalid: number = false;"],
        ["/src/lib/skip/broken.ts", "const incomplete = ;"],
        ["/src/outside.ts", "const other = ;"],
    ]);
    const issues = rejected({ ...environment, mode: "config", configFileName, files });
    assert.deepEqual(issues.map(issue => issue.code), [2322]);
});

test("compiler byte offsets are not used as JavaScript offsets in diagnostics", () => {
    const source = "// 🐚\r\nconst café = missing;";
    const issue = rejected(project(source)).find(item => item.code === 2304);
    if (!issue?.file) assert.fail("No diagnostic at the actual file");
    assert.equal(source.slice(issue.loc.pos, issue.loc.end), "missing");
    assert.match(issue.message, /missing/);
});

test("fileless selection failures and independent source errors retain their original sites", () => {
    const input = project("function unused(){ return absent; } const bad: number = false;");
    const issues = rejected({ ...input, rootFiles: [...input.rootFiles, "/src/missing.ts"] });
    assert.deepEqual(issues.map(issue => issue.code), [6053, 2304, 2322]);
    assert.equal(issues[0]?.file, undefined);
    assert.ok(issues[1]?.file && issues[1].file === issues[2]?.file);
    const source = input.files.get(entry);
    if (!source) assert.fail("Missing source");
    assert.deepEqual(issues.slice(1).map(issue => source.slice(issue.loc.pos, issue.loc.end)), ["absent", "bad"]);
});

test("suppression comments, skipping and writer options cannot admit an unchecked file", () => {
    const invalid = project("// @ts-ignore\nconst bad: number = false;");
    assert.ok(rejected(invalid).some(issue => issue.code === 100002));
    accepted(project('const text = "// @ts-ignore";'));
    for (const compilerOptions of [{ noCheck: true }, { skipLibCheck: true }, { target: "es2022" }]) {
        const configFileName = "/src/config.json";
        const input = project("export const valid = true;");
        input.files.set(configFileName, JSON.stringify({ compilerOptions, files: ["main.ts"] }));
        const config = { ...environment, mode: "config", files: input.files, configFileName } satisfies SourceProject;
        assert.ok(rejected(config).some(issue => issue.code === 100001));
    }
});

test("syntax errors and duplicate bindings reject before a program can escape", () => {
    assert.ok(rejected(project("const broken = ;")).some(issue => issue.code === 1109));
    assert.ok(rejected(project("const item = 1; const item = 2;")).some(issue => issue.code === 2451));
});

test("the checked program retains its own files, text, ranges and query identity across edits", () => {
    const source = "// 🪶\r\nexport const café = 1;\r\n";
    const input = project(source);
    const first = accepted(input);
    const file = first.getSourceFile(entry);
    if (!file) assert.fail("Missing file");
    assert.ok(first.sourceFiles.includes(file) && first.containsSourceFile(file));
    const queries = first.getSourceFileQueries(file);
    assert.ok(queries.sourceFile === file && queries.ast === first.ast);
    const statement = first.ast.statements(file)[0];
    const range = first.ast.authoredRange(statement);
    if (range.kind !== "authored") assert.fail(range.kind);
    assert.equal(source.slice(range.start, range.end), "export const café = 1;");

    input.files.set(entry, "export const café = 2;");
    const second = accepted(input);
    assert.ok(second.getSourceFile(entry) !== file);
    assert.equal(second.containsSourceFile(file), false);
    assert.throws(() => second.getSourceFileQueries(file), /exact source file/);
    assert.equal(first.ast.getSourceText(file), source);
    assert.ok(first.getSourceFileQueries(file) === queries);
});
