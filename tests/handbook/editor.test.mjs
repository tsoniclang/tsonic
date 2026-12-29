// Use the generated project's settings and the installed TypeScript compiler.
// Keep refused examples and errors in library implementations out of the
// count of valid examples with editor diagnostics.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { createRequire } from "node:module";
const ts = createRequire(new URL("../../compilers/shared/package.json", import.meta.url))("typescript");
import { declarations } from "../../tools/release/src/editor.mjs";

const root = resolve(import.meta.dirname, "../..");
const book = join(root, "docs/handbook");

function settings(target, paths) {
    const source = readFileSync(join(root, "cli/command/src/output/create.ts"), "utf8");
    const tree = ts.createSourceFile("create.ts", source, ts.ScriptTarget.Latest);
    const editor = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "editor");
    const calls = editor.body.statements
        .filter(ts.isExpressionStatement)
        .map(statement => statement.expression)
        .filter(
            call => ts.isCallExpression(call) && ts.isIdentifier(call.expression) && call.expression.text === "write",
        );
    assert.equal(calls.length, 1, "one tsconfig write in editor");
    const template = calls[0].arguments[2];
    assert.ok(ts.isTemplateExpression(template));
    const spans = template.templateSpans;
    assert.deepEqual(
        spans.map(span => span.expression.getText(tree).replace(/\s/g, "")),
        ["paths(folder,target)", "target.name()"],
    );
    const entries = JSON.stringify(paths).slice(1, -1);
    return JSON.parse(template.head.text + entries + spans[0].literal.text + target + spans[1].literal.text);
}

function put(path, contents) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
}

function install(folder, target) {
    const modules = join(folder, "node_modules");
    const home = resolve(process.env.TSONIC_LIBRARIES ?? join(root, "libs"));
    const provider = target === "js" ? "js" : "native";
    const sources = [
        ["node-" + provider, "modules/node/" + provider],
        ["globals-" + provider, "modules/js/" + provider],
        ["gpu", "packages/gpu"],
        ["json", "packages/json"],
        ["simd", "packages/simd"],
        ["memory", "packages/memory"],
        ...(target === "mojo" ? [["pointers", "packages/pointers"]] : []),
    ];
    mkdirSync(join(modules, "@tsonic"), { recursive: true });
    symlinkSync(join(root, "cli/launcher"), join(modules, "tsonic"), "dir");
    const paths = {};
    for (const [pkg, path] of sources) {
        const source = join(home, path);
        if (!existsSync(join(source, "src"))) {
            continue;
        }
        declarations(source, join(modules, "@tsonic", pkg, "types"));
        const config = join(source, "tsonic.json");
        if (!existsSync(config)) {
            continue;
        }
        const { name } = JSON.parse(readFileSync(config, "utf8"));
        if (!name) {
            continue;
        }
        const base = "./node_modules/@tsonic/" + pkg;
        if (!name.endsWith(":")) {
            paths[name] = [base + "/types/index.d.ts", base + "/src/index.ts"];
        }
        paths[name + (name.endsWith(":") ? "*" : "/*")] = [base + "/types/*", base + "/src/*"];
    }
    paths["*"] = ["./node_modules/*/types/index.d.ts", "./node_modules/*/src/index.ts"];
    return paths;
}

function examples(folder, target) {
    const files = new Map();
    const groups = new Map();
    const pattern = /^```ts\b(.*)\n([^]*?)^```/gm;
    for (const page of readdirSync(book, { recursive: true }).sort()) {
        if (!page.endsWith(".md")) {
            continue;
        }
        const text = readFileSync(join(book, page), "utf8");
        for (const match of text.matchAll(pattern)) {
            const [, header, body] = match;
            const attr = name => new RegExp(name + "=[\"']([^\"']+)[\"']").exec(header)?.[1];
            if ((attr("target") ?? "js") !== target) {
                continue;
            }
            const key = page + "#" + (attr("project") ?? match.index);
            if (!groups.has(key)) {
                groups.set(key, { id: groups.size, kind: "example" });
            }
            const group = groups.get(key);
            if (attr("refused")) {
                group.kind = "refusal";
            }
            if (header.includes("sketch")) {
                group.kind = "sketch";
            }
            const name = attr("file") ?? "example.ts";
            assert.ok(!name.split("/").includes("..") && /^[\w./-]+$/.test(name));
            const path = join(folder, "src", String(group.id), name);
            assert.ok(!files.has(path), path);
            put(path, body);
            files.set(path, { group, page, line: text.slice(0, match.index).split("\n").length + 1 });
        }
    }
    return files;
}

function report(program, files, output, errors, probe) {
    const findings = [];
    const failed = new Set();
    const totals = { example: 0, sketch: 0, refusal: 0, library: 0, global: 0, launcher: 0, config: 0 };
    for (const d of [...errors, ...ts.getPreEmitDiagnostics(program)]) {
        const name = d.file?.fileName;
        const message = ts.flattenDiagnosticMessageText(d.messageText, " ");
        const source = files.get(name);
        const line = d.file?.getLineAndCharacterOfPosition(d.start ?? 0).line ?? -1;
        const kind = errors.includes(d)
            ? "config"
            : !name
              ? "global"
              : name === probe || name.includes("/launcher/types/") || name.includes("/node_modules/tsonic/types/")
                ? "launcher"
                : (source?.group.kind ?? "library");
        if (kind === "example") {
            failed.add(name);
        }
        totals[kind]++;
        findings.push({ kind, file: source?.page ?? name, line: line + (source?.line ?? 1), code: d.code, message });
    }
    const examples = [...files.values()].filter(source => source.group.kind === "example").length;
    put(output, JSON.stringify({ blocks: files.size, examples, affected: failed.size, totals, findings }, null, 2));
    console.log("Editor diagnostics", files.size, examples, failed.size, totals, output);
    return findings.filter(d => ["global", "launcher", "config"].includes(d.kind));
}

test("editor declarations cover handbook sources", () => {
    const temporary = join(root, ".temp");
    mkdirSync(temporary, { recursive: true });
    const failures = [];
    let count = 0;
    for (const target of ["js", "mojo"]) {
        const folder = mkdtempSync(join(temporary, "editor-" + target + "-"));
        const files = examples(folder, target);
        if (!files.size) {
            continue;
        }
        const paths = install(folder, target);
        const config = join(folder, "tsconfig.json");
        const data = settings(target, paths);
        put(config, JSON.stringify(data));
        const parsed = ts.parseJsonConfigFileContent(data, ts.sys, folder, {}, config);
        // Exercise noLib globals even if the handbook examples change.
        const probe = join(folder, "src", "globals.ts");
        put(
            probe,
            `
function* values(): Generator<number> { yield 1; }
async function* stream(p: Promise<number>): AsyncGenerator<number> {
    yield await p;
    yield* values();
}
async function consume(p: Promise<number>): Promise<void> {
    for await (const value of stream(p)) { const n: number = value; }
}
`,
        );
        const program = ts.createProgram([...files.keys(), probe], parsed.options);
        const errors = report(program, files, join(folder, "diagnostics.json"), parsed.errors, probe);
        for (const error of errors) {
            failures.push({ target, ...error });
        }
        count += files.size;
    }
    assert.ok(count > 0);
    assert.deepEqual(failures, []);
});

test("library declarations expose both bodies and omit runtime imports", () => {
    mkdirSync(join(root, ".temp"), { recursive: true });
    const folder = mkdtempSync(join(root, ".temp/editor-overloads-"));
    put(
        join(folder, "src/index.ts"),
        `
import { print } from "native";
export function show(x: int32): string { return print(x); }
export function show(x: string): string { return x; }
export class Box {
    read(x: string): string { return x; }
    read(x: int32): string { return print(x); }
}
`,
    );
    declarations(folder);
    const result = readFileSync(join(folder, "types/index.d.ts"), "utf8");
    assert.equal(result.match(/function show\(/g)?.length, 2);
    assert.equal(result.match(/read\(/g)?.length, 2);
    assert.doesNotMatch(result, /native|print/);
});

test("public overloads stay callable without exposing private constructors or methods", () => {
    mkdirSync(join(root, ".temp"), { recursive: true });
    const folder = mkdtempSync(join(root, ".temp/editor-access-"));
    put(
        join(folder, "src/index.ts"),
        `
export class Request {
    constructor(input: string) {}
    constructor(input: number) {}
    private constructor(handle: boolean) {}
    private read(handle: boolean): string { return ""; }
    read(input: string): string { return input; }
    static read(input: boolean): boolean { return input; }
}
export class Closed {
    private constructor(input: string) {}
}
`,
    );
    declarations(folder);
    const declaration = join(folder, "types/index.d.ts");
    const client = join(folder, "types/client.ts");
    put(
        client,
        `
import { Request, Closed } from "./index";
new Request("url").read("name");
new Request(1);
Request.read(true);
// @ts-expect-error The handle constructor is private.
new Request(true);
// @ts-expect-error The instance overload is private.
new Request("url").read(true);
// @ts-expect-error There is no public default constructor.
new Closed();
`,
    );
    const program = ts.createProgram([client, declaration], {
        noLib: true,
        types: [],
        strict: true,
        target: ts.ScriptTarget.ESNext,
    });
    assert.deepEqual(
        program.getSemanticDiagnostics().map(row => [row.code, row.messageText]),
        [],
    );
});
