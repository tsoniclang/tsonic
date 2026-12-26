// Use the generated project's settings and the installed TypeScript compiler.
// Keep refused examples and errors in library implementations out of the
// count of valid examples with editor diagnostics.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { declarations } from "../../scripts/editor.mjs";

const root = resolve(import.meta.dirname, "../..");
const book = join(root, "docs/handbook");

function settings(target) {
    const source = readFileSync(join(root, "command/output/create.ts"), "utf8");
    const template = source.split("write(folder, path, `")[1].split("`")[0];
    return JSON.parse(template.replaceAll("${target}", target));
}

function put(path, contents) {
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, contents);
}

function install(folder, target) {
    const modules = join(folder, "node_modules");
    const home = resolve(process.env.TSONIC_LIBRARIES ?? join(root, ".."));
    const sources = [
        ["node-" + target, "node-" + target],
        ["globals-" + target, "globals-" + target],
        ["gpu", "libs/gpu"], ["json", "libs/json"], ["simd", "libs/simd"],
        ["memory", "libs/memory"], ...(target === "mojo" ? [["pointers", "libs/pointers"]] : [])
    ];
    mkdirSync(join(modules, "@tsonic"), {recursive: true});
    symlinkSync(join(root, "launcher"), join(modules, "tsonic"), "dir");
    for (const [pkg, path] of sources) {
        const source = join(home, path);
        if (existsSync(join(source, "src"))) declarations(source, join(modules, "@tsonic", pkg, "types"));
    }
}

function examples(folder, target) {
    const files = new Map();
    const groups = new Map();
    const pattern = /^```ts\b(.*)\n([^]*?)^```/gm;
    for (const page of readdirSync(book, {recursive: true}).sort()) {
        if (!page.endsWith(".md")) continue;
        const text = readFileSync(join(book, page), "utf8");
        for (const match of text.matchAll(pattern)) {
            const [, header, body] = match;
            const attr = name => new RegExp(name + '=["\']([^"\']+)["\']').exec(header)?.[1];
            if ((attr("target") ?? "js") !== target) continue;
            const key = page + "#" + (attr("project") ?? match.index);
            if (!groups.has(key)) groups.set(key, {id: groups.size, kind: "example"});
            const group = groups.get(key);
            if (attr("refused")) group.kind = "refusal";
            if (header.includes("sketch")) group.kind = "sketch";
            const name = attr("file") ?? "example.ts";
            assert.ok(!name.split("/").includes("..") && /^[\w./-]+$/.test(name));
            const path = join(folder, "src", String(group.id), name);
            assert.ok(!files.has(path), path);
            put(path, body);
            files.set(path, {group, page, line: text.slice(0, match.index).split("\n").length + 1});
        }
    }
    return files;
}

function report(program, files, output) {
    const findings = [];
    const failed = new Set();
    const totals = {example: 0, sketch: 0, refusal: 0, library: 0};
    for (const d of ts.getPreEmitDiagnostics(program)) {
        const name = d.file?.fileName;
        const message = ts.flattenDiagnosticMessageText(d.messageText, " ");
        assert.ok(name && !name.includes("/launcher/types/"), message);
        const source = files.get(name);
        const line = d.file.getLineAndCharacterOfPosition(d.start ?? 0).line;
        const kind = source?.group.kind ?? "library";
        if (kind === "example") failed.add(name);
        totals[kind]++;
        findings.push({kind, file: source?.page ?? name, line: line + (source?.line ?? 1), code: d.code, message});
    }
    put(output, JSON.stringify({blocks: files.size, affected: failed.size, totals, findings}, null, 2));
    console.log("Editor diagnostics", files.size, failed.size, totals, output);
}

test("editor declarations cover handbook sources", () => {
    const temporary = join(root, ".temp");
    mkdirSync(temporary, {recursive: true});
    let count = 0;
    for (const target of ["js", "mojo"]) {
        const folder = mkdtempSync(join(temporary, "editor-" + target + "-"));
        const files = examples(folder, target);
        if (!files.size) continue;
        install(folder, target);
        const config = join(folder, "tsconfig.json");
        const data = settings(target);
        put(config, JSON.stringify(data));
        const parsed = ts.parseJsonConfigFileContent(data, ts.sys, folder, {}, config);
        assert.equal(parsed.errors.length, 0);
        const program = ts.createProgram([...files.keys()], parsed.options);
        report(program, files, join(folder, "diagnostics.json"));
        count += files.size;
    }
    assert.ok(count > 0);
});

test("library declarations expose both bodies and omit runtime imports", () => {
    mkdirSync(join(root, ".temp"), {recursive: true});
    const folder = mkdtempSync(join(root, ".temp/editor-overloads-"));
    put(join(folder, "src/index.ts"), `
import { print } from "native";
export function show(x: int32): string { return print(x); }
export function show(x: string): string { return x; }
export class Box {
    read(x: string): string { return x; }
    read(x: int32): string { return print(x); }
}
`);
    declarations(folder);
    const result = readFileSync(join(folder, "types/index.d.ts"), "utf8");
    assert.equal(result.match(/function show\(/g)?.length, 2);
    assert.equal(result.match(/read\(/g)?.length, 2);
    assert.doesNotMatch(result, /native|print/);
});
