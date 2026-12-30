import { sentenceCodes } from "./declarations.ts";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, sep } from "node:path/posix";
import { test } from "node:test";
import ts from "typescript";
import { checkFunctions, checkLength } from "./rules.ts";

const design = readFileSync("../../cli/command/design/21-command.md", "utf8");
const files = readdirSync("../../cli/command/src", { recursive: true, encoding: "utf8" })
    .map(path => path.replaceAll("\\", sep))
    .filter(path => path.endsWith(".ts"));
const sources = new Map(
    files
        .filter(path => !path.startsWith("contract/"))
        .sort()
        .map(path => [path, readFileSync(join("../../cli/command/src", path), "utf8")]),
);

// What the command can use besides its own files: the interface of the frontend, and three libraries.
const outside = [
    /^@index$/,
    /^@public\/[a-z-]+$/,
    /^@program\/rows\/program$/,
    /^@project\/project$/,
    /^@platform\/(input|list|text|vocabulary)$/,
    /^node:(fs|path|process)$/,
];

// The files of the command that this one imports.
function importsOf(file: string, source: string): string[] {
    const own: string[] = [];
    for (const { fileName: path } of ts.preProcessFile(source).importedFiles) {
        if (!path.startsWith(".")) {
            assert.ok(
                outside.some(allowed => allowed.test(path)),
                file + " imports " + path,
            );
            continue;
        }
        const target = join(dirname(file), path) + ".ts";
        assert.ok(sources.has(target), file + " imports " + path);
        // The reader for settings knows nothing of the command but its findings.
        if (file.startsWith("settings/")) {
            assert.ok(target.startsWith("settings/") || target === "output/finding.ts", file + " imports " + path);
        }
        own.push(target);
    }
    return own;
}

// The texts of a source that are no paths of imports. The parts of a template are texts too.
function textsOf(file: string, source: string): string[] {
    const texts: string[] = [];
    function visit(node: ts.Node): void {
        if (ts.isImportDeclaration(node)) {
            return;
        }
        if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
            texts.push(node.text);
        }
        ts.forEachChild(node, visit);
    }
    visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest));
    return texts;
}

test("the files of the command are those of the design", () => {
    const table = design.slice(design.indexOf("| File in `cli/command/src` |"), design.indexOf("**Imports.**"));
    const planned = [...table.matchAll(/^\| `([a-z/]+)` \|/gm)].map(([, name]) => name + ".ts");
    assert.deepEqual([...sources.keys()], planned.sort());
});

test("a file of the command imports what the design allows, and never itself", () => {
    const active = new Set<string>(),
        complete = new Set<string>();
    function follow(file: string): void {
        if (complete.has(file)) {
            return;
        }
        assert.ok(!active.has(file), "Import cycle " + [...active, file].join(" -> "));
        active.add(file);
        for (const target of importsOf(file, sources.get(file) ?? "")) {
            follow(target);
        }
        active.delete(file);
        complete.add(file);
    }
    for (const file of sources.keys()) {
        follow(file);
    }
    assert.throws(() => importsOf("run.ts", 'import { x } from "@typing/bodies/check";'), /imports @typing/);
    assert.throws(() => importsOf("run.ts", 'import { x } from "node:child_process";'), /imports node:/);
    assert.throws(() => importsOf("settings/read.ts", 'import { x } from "../run";'), /imports/);
});

test("the files and functions of the command are as short as those of the compiler", () => {
    for (const [file, source] of sources) {
        checkLength(file, source);
        checkFunctions(file, source);
    }
});

// A target gives its name, and a library is found by the settings of a package.
test("the command names no target and no library", () => {
    const named = /^(js|cil|mojo|rust)$|\btsonic-(js|cil|mojo|rust)\b|^(node|js):|^@.|\b(npm|nuget)\b/i;
    assert.equal(named.test("@scope/pkg"), true);
    assert.equal(named.test("@"), false, "An instance separator alone does not name a package");
    // The common library is the one package that the command knows, and npm installs it. One file has both texts.
    const allowed = ["@tsonic/common", "npm install "];
    const refused = (file: string, source: string): string[] =>
        textsOf(file, source).filter(
            text => named.test(text) && !(file === "package/npm.ts" && allowed.includes(text)),
        );
    for (const [file, source] of sources) {
        assert.deepEqual(refused(file, source), [], file);
    }
    const common = 'const a = "@tsonic/common";';
    assert.deepEqual(refused("package/npm.ts", common), []);
    assert.deepEqual(refused("package/sources.ts", common), ["@tsonic/common"]);
    assert.deepEqual(refused("package/npm.ts", 'const a = "@tsonic/rust";'), ["@tsonic/rust"]);
    const install = "const a = `npm install ${b}`;";
    assert.deepEqual(refused("package/npm.ts", install), []);
    assert.deepEqual(refused("run.ts", install), ["npm install "]);
    assert.deepEqual(refused("package/npm.ts", "const a = `npm publish ${b}`;"), ["npm publish "]);
    assert.deepEqual(
        textsOf("a.ts", 'import { a } from "node:fs"; const b = `tsonic-js ${c} js`; f("js:x");').filter(text =>
            named.test(text),
        ),
        ["tsonic-js ", "js:x"],
    );
});

test("every code of the frontend has a sentence", () => {
    const codes = [
        ...readFileSync("../../docs/handbook/reference/errors.md", "utf8").matchAll(/^\| `([A-Z]+\d+)` \|/gm),
    ].map(([, code]) => code);
    const said = new Set<string | undefined>(sentenceCodes(readFileSync("src/public/messages.ts", "utf8")));
    assert.ok(codes.length > 50);
    assert.deepEqual(
        codes.filter(code => !said.has(code)),
        [],
    );
});

test("nothing in the compiler imports the command", () => {
    for (const path of readdirSync("src", { recursive: true, encoding: "utf8" }).filter(path => path.endsWith(".ts"))) {
        for (const { fileName } of ts.preProcessFile(readFileSync(join("src", path), "utf8")).importedFiles) {
            assert.doesNotMatch(fileName, /command\//, path);
        }
    }
});
