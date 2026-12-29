import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { checkBoundaries, checkImport, checkMap } from "./modules.ts";
import { allowed, host, portable, selfBuild, standalone } from "./inventory.ts";

const inputs = new Set([...portable, ...host]);

// Only the closed verifier may obtain the constructor. Check the original
// export name so a rename, a namespace or a re-export cannot bypass this.
function checkVerified(file: string, path: string, node: ts.ImportDeclaration | ts.ExportDeclaration): void {
    if (file === "verify/checks/verify.ts" || !path.endsWith("/verified.js")) {
        return;
    }
    if (join(file, "..", path).replaceAll(sep, "/") !== "core/bodies/verified.js") {
        return;
    }
    const names = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : node.exportClause;
    if (ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly) {
        return;
    }
    if (names === undefined && ts.isImportDeclaration(node)) {
        return;
    }
    assert.ok(
        names && (ts.isNamedImports(names) || ts.isNamedExports(names)),
        file + " exposes the Verified constructor",
    );
    for (const item of names.elements) {
        if ((item.propertyName ?? item.name).text === "Verified") {
            assert.ok(item.isTypeOnly, file + " imports the Verified constructor");
        }
    }
}

function dependencies(file: string, source: string): Map<string, boolean> {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, file === "core/bodies/verified.ts");
    const imports = new Map<string, boolean>();
    function collect(node: ts.Node): void {
        if (file === "core/bodies/verified.ts" && ts.isIdentifier(node) && node.text === "Verified") {
            assert.ok(
                ts.isClassDeclaration(node.parent) || ts.isTypeNode(node.parent),
                file + " uses the Verified constructor",
            );
        }
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            const path = node.moduleSpecifier;
            if (path === undefined) {
                return;
            }
            if (!ts.isStringLiteral(path)) {
                assert.fail(file + ": expected a module path");
            }
            checkVerified(file, path.text, node);
            const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly;
            imports.set(path.text, !typeOnly || imports.get(path.text) === true);
        }
        if (
            ts.isImportTypeNode(node) ||
            ts.isImportEqualsDeclaration(node) ||
            (ts.isCallExpression(node) &&
                (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
                    (ts.isIdentifier(node.expression) && node.expression.text === "require")))
        ) {
            assert.fail(file + ": only static ESM edges are allowed");
        }
        ts.forEachChild(node, collect);
    }
    collect(tree);
    return imports;
}

function importsOf(file: string, source: string): string[] {
    const runtime: string[] = [];
    for (const [path, value] of dependencies(file, source)) {
        if (path === "tsonic/core" || path === "tsonic/resources" || path === "tsonic/collections") {
            assert.ok(host.includes(file));
            continue;
        }
        const local = /^\.\.?\//.test(path) && path.endsWith(".js");
        const target = local ? join(file, "..", path.slice(0, -3) + ".ts").replaceAll(sep, "/") : path;
        assert.ok(
            (local ? inputs.has(target) : path.startsWith("node:")) && allowed(file, target),
            file + " cannot import " + path,
        );
        if (local && !host.includes(target)) {
            checkImport(file, target);
        }
        if (local && value) {
            runtime.push(target);
        }
    }
    return runtime;
}

function checkCycles(graph: Map<string, string[]>) {
    const done = new Set<string>();
    const visiting = new Set<string>();
    function visit(file: string): void {
        if (done.has(file)) {
            return;
        }
        assert.ok(!visiting.has(file), "Runtime cycle " + [...visiting, file].join(" -> "));
        visiting.add(file);
        for (const target of graph.get(file) ?? []) {
            visit(target);
        }
        visiting.delete(file);
        done.add(file);
    }
    for (const file of graph.keys()) {
        visit(file);
    }
}

// The part index assigns all chapters of a subject to the same owner.
function chapters(directory: string): Map<string, string> {
    const parts = new Map<string, string>();
    const index = readFileSync(join(directory, "README.md"), "utf8");
    const table = index.split("| Part | Contents | File |")[1]!.split("\n\n")[0]!;
    for (const line of table.split("\n")) {
        const part = /^\| (\d+) \|/.exec(line);
        if (!part) {
            continue;
        }
        for (const link of line.matchAll(/\]\(([^)]+\.md)\)/g)) {
            const file = link[1]!;
            assert.ok(!parts.has(file), "Duplicate chapter " + file);
            parts.set(file, part[1]!.padStart(2, "0"));
        }
    }
    const files = readdirSync(directory, { recursive: true, encoding: "utf8" })
        .filter(name => name.endsWith(".md") && name !== "README.md")
        .map(name => name.replaceAll(sep, "/"));
    const command = "../../../../../cli/command/design/";
    for (const file of readdirSync(join(directory, command), { recursive: true, encoding: "utf8" })) {
        if (file.endsWith(".md")) {
            files.push(command + file);
        }
    }
    assert.deepEqual([...parts.keys()].sort(), files.sort());
    return parts;
}

function filesOf(folder: string): string[] {
    return readdirSync(folder, { recursive: true, encoding: "utf8", withFileTypes: true })
        .filter(entry => !entry.isDirectory())
        .map(entry => relative(folder, join(entry.parentPath, entry.name)).replaceAll(sep, "/"))
        .sort();
}

test("the command tree and its responsibility table each name exactly the command sources", () => {
    const design = readFileSync("../../cli/command/design/21-command.md", "utf8");
    const tree = design.split("\n    cli/command/src/\n")[1]!.split("\n\n")[0]!;
    const names: string[] = [];
    const folders: string[] = [];
    let folder = "";
    for (const line of tree.split("\n")) {
        const part = /^( {8}| {12})([\w-]+(?:\/|\.ts))(?:\s|$)/.exec(line);
        assert.ok(part, line);
        const name = part[2]!;
        const nested = part[1]!.length === 12;
        if (name.endsWith("/")) {
            assert.ok(!nested, line);
            folder = name;
            folders.push(name);
        } else {
            assert.ok(!nested || folder, line);
            names.push((nested ? folder : "") + name);
        }
    }
    const table = design.split("| File in `cli/command/src` | Owns | Excludes |\n")[1]!.split("\n\n")[0]!;
    const rows = table
        .split("\n")
        .slice(1)
        .map(line => {
            const match = /^\| `([\w/-]+)` \|/.exec(line);
            assert.ok(match, line);
            return match[1] + ".ts";
        });
    const directories = readdirSync("../../cli/command/src", { withFileTypes: true }).filter(entry =>
        entry.isDirectory(),
    );
    assert.deepEqual(folders.sort(), directories.map(entry => entry.name + "/").sort(), "command folders");
    // Part 21 lists the contract programs as one folder. Its file table covers only command sources.
    const files = filesOf("../../cli/command/src").filter(name => !name.startsWith("contract/"));
    assert.deepEqual(names.sort(), files, "command tree");
    assert.deepEqual(rows.sort(), files, "command responsibilities");
});

test("the written files of each stage match the low-level design", () => {
    const planned = new Set<string>();
    const written = new Set<string>();
    const owners = new Map<string, string>();
    const directory = "design/legacy/lld";
    for (const [file, part] of chapters(directory)) {
        const text = readFileSync(join(directory, file), "utf8");
        for (const line of text.split("\n")) {
            // An unquoted source path in the first column assigns ownership. Quoted paths are references.
            if (!/^\| (?:[\w.-]+\/|index(?: |$))/.test(line)) {
                continue;
            }
            const row = /^\| ((?:[a-z][a-z0-9-]*\/)*[a-z0-9-]+)( \(not written yet\))? \|/.exec(line);
            assert.ok(row, file + " has an invalid file row " + line);
            const path = row[1] + ".ts";
            assert.ok(!planned.has(path) && !written.has(path), "duplicate design entry " + path);
            if (!row[2]) {
                owners.set(path, part);
            }
            (row[2] ? planned : written).add(path);
        }
    }
    const files = filesOf("src");
    for (const file of files) {
        assert.ok(!planned.has(file), "still marked as planned " + file);
    }
    assert.deepEqual([...written].sort(), files, "source files and chapter rows");
    assert.deepEqual(
        [...written].sort(),
        [...portable, ...standalone, ...selfBuild].sort(),
        "build inputs and chapter rows",
    );
    checkMap(owners);
    checkBoundaries(owners);
});

test("the driver supplies every portable body and host declaration in root order", async () => {
    const { frontend } = await import("@tsonic/host/build");
    assert.equal(inputs.size, portable.length + host.length);
    for (const file of standalone) {
        assert.equal(dependencies(file, readFileSync(join("src", file), "utf8")).size, 0, file);
    }
    const project = await frontend();
    assert.deepEqual(project.spec.roots, [...portable, ...host]);
    assert.deepEqual(
        project.files.map(unit => unit.path),
        [...portable, ...host],
    );
    for (const { path, bytes, external } of project.files) {
        if (host.includes(path)) {
            assert.ok(external, path);
        } else {
            assert.deepEqual(bytes, readFileSync(join("src", path)), path);
        }
    }
});

test("each compiler host receives the shared bodies and its own text units", async () => {
    const { selfBuildSources } = await import("@tsonic/host/build");
    for (const encoding of ["utf8", "utf16"] as const) {
        const files = await selfBuildSources(encoding);
        const other = encoding === "utf8" ? "units16" : "units8";
        const expected = new Map<string, string>();
        for (const path of selfBuild) {
            if (path.endsWith("/" + other + ".ts")) {
                continue;
            }
            const name = path
                .split("/")
                .at(-1)!
                .replace(/^units(8|16)/, "units");
            const root = name === "format.ts" ? "backend/src" : "frontend";
            const source = readFileSync(join("src", path), "utf8");
            expected.set(root + "/platform/" + name, source);
            const imports = dependencies(path, source);
            assert.equal(imports.has("common:text"), name === "strings.ts" || name === "units.ts", path);
            for (const specifier of imports.keys()) {
                assert.ok(
                    [
                        "common:text",
                        "./units.js",
                        "./bits.js",
                        "./ieee.js",
                        "./bitcast.js",
                        "@platform/bits",
                        "@platform/ieee",
                    ].includes(specifier),
                    path,
                );
            }
        }
        assert.deepEqual(files, expected);
    }
});

// A backend has to supply all that these modules declare.
test("a source uses everything that a module of the platform declares", async () => {
    const { frontend } = await import("@tsonic/host/build");
    const { files } = await frontend();
    const used = new Set<string>();
    const declared: string[] = [];
    for (const { path, bytes, external } of files) {
        const tree = ts.createSourceFile(path, new TextDecoder().decode(bytes), ts.ScriptTarget.Latest);
        for (const node of tree.statements) {
            if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
                const names = node.importClause?.namedBindings;
                assert.ok(names !== undefined && ts.isNamedImports(names), path + ": expected named imports");
                const target = join(path, "..", node.moduleSpecifier.text.slice(0, -3) + ".ts").replaceAll(sep, "/");
                for (const { propertyName, name } of names.elements) {
                    used.add(target + " " + (propertyName ?? name).text);
                }
            }
            if (external === undefined) {
                continue;
            }
            if (
                ts.isExportDeclaration(node) &&
                node.exportClause !== undefined &&
                ts.isNamedExports(node.exportClause)
            ) {
                for (const { name } of node.exportClause.elements) {
                    declared.push(path + " " + name.text);
                }
            } else if (
                (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
                node.modifiers?.some(row => row.kind === ts.SyntaxKind.ExportKeyword)
            ) {
                declared.push(path + " " + node.name?.text);
            }
        }
    }
    assert.ok(declared.length > 0);
    assert.deepEqual(
        declared.filter(name => !used.has(name)),
        [],
    );
});

test("all static imports obey decision ownership and runtime imports are acyclic", async () => {
    const graph = new Map<string, string[]>();
    const { frontend } = await import("@tsonic/host/build");
    for (const file of (await frontend()).files) {
        graph.set(file.path, importsOf(file.path, new TextDecoder().decode(file.bytes)));
    }
    checkCycles(graph);
    assert.throws(
        () =>
            checkCycles(
                new Map([
                    ["a", ["b"]],
                    ["b", ["a"]],
                ]),
            ),
        /Runtime cycle/,
    );
    for (const [file, specifier] of [
        ["base/identity/id.ts", "../project/node.js"],
        ["project/input.ts", "./../project/node.js"],
        ["base/identity/id.ts", "node:fs"],
        ["index.ts", "node:child_process"],
        ["syntax/tree/tree.ts", "typescript"],
        ["syntax/tree/tree.ts", "../../names/resolution/scopes.js"],
        ["names/resolution/scopes.ts", "../../types/formation/formation.js"],
        ["types/formation/formation.ts", "../../program/rows/program.js"],
        ["core/bodies/body.ts", "../../project/input.js"],
    ] as const) {
        assert.throws(() => importsOf(file, 'import type { T } from "' + specifier + '";'), /cannot import/);
    }
});

test("only verify can import the Verified constructor", () => {
    const file = "program/assembly/compile.ts";
    const path = '"../../core/bodies/verified.js"';
    for (const form of [
        "import { Verified }",
        "import { Verified as V }",
        "import * as rows",
        "export *",
        "export { Verified as V }",
    ]) {
        assert.throws(() => dependencies(file, form + " from " + path), /Verified constructor/);
    }
    assert.throws(
        () => dependencies("core/bodies/verified.ts", "const V = Verified; new V();"),
        /Verified constructor/,
    );
    dependencies(file, "import { type Verified as V, Facts } from " + path);
    dependencies(file, "import type { Verified } from " + path);
    dependencies("verify/checks/verify.ts", "import { Verified } from " + path);
});

test("the inventory sees type edges and re-exports, and refuses dynamic loading", () => {
    const sample = 'import type { Node } from "checker"; export { readFile } from "node:fs";';
    assert.deepEqual([...dependencies("sample.ts", sample).keys()], ["checker", "node:fs"]);
    for (const statement of [
        'type Node = import("checker").Node;',
        'import checker = require("checker");',
        'const checker = require("checker");',
        "const checker = import(moduleName);",
    ]) {
        assert.throws(() => dependencies("sample.ts", statement), /static ESM/);
    }
});

test("only the checked source contract is exported", async () => {
    const contract = await import("@tsonic/host");
    const surface = readFileSync("bootstrap/host.d.ts", "utf8");
    const names = [...surface.matchAll(/^export function (\w+)/gm)].map(match => match[1]);
    assert.deepEqual(Object.keys(contract).sort(), names.sort());

    for (const specifier of [
        "@tsonic/host/dist/model/source.js",
        "@tsonic/host/dist/project/node.js",
        "@tsonic/host/dist/checked/program.js",
        "@tsonic/host/package.json",
    ]) {
        assert.throws(() => import.meta.resolve(specifier), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
    }
});

test("the grammar and operator labels are the names of their constants", () => {
    for (const [file, prefix, value, count] of [
        ["operators", "op", "NumericOperator", 19],
        ["terminals", "token", "Terminal", 68],
    ] as const) {
        const source = readFileSync("src/syntax/tokens/" + file + ".ts", "utf8");
        const labels = new Set<string>();
        for (const [, key, type, label] of source.matchAll(/export const (\w+) = new (\w+)\("(\w+)"\);/g)) {
            assert.ok(label);
            assert.equal(type, value);
            assert.equal(key, prefix + label);
            assert.ok(!labels.has(label));
            labels.add(label);
        }
        assert.equal(labels.size, count);
    }
});
