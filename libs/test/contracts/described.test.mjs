import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../..");
const compiler = process.env.TSONIC_ROOT ?? join(root, "../compilers/shared");
const { current } = await import(pathToFileURL(join(compiler, "test/cases/current.mjs")));
const { projectOf } = await import(pathToFileURL(join(compiler, "test/cases/read.mjs")));
const example = file => readFileSync(join(root, "test/contracts/language/ast", file + ".tsonic.ts"), "utf8");
const imports = ["ast", "text", "collections"];
const graph = [];
const modules = new Set(imports);
for (const name of modules) {
    const module = name + ".ts";
    const text = readFileSync(join(root, "common/src", module), "utf8");
    graph.push({ instance: "common", module, text });
    for (const [, path] of text.matchAll(/\bfrom\s+"(\.[^"]+)"/g)) {
        modules.add(posix.join(posix.dirname(name), path));
    }
}

// The graph variants have private constructors. Widen only the helper input in a
// private copy of the example so that the test runs the example's own dispatch and fallback.
function widened(file, parameter) {
    const source = example(file);
    assert.equal(source.split(parameter).length, 2);
    return source.replace(parameter, parameter + " | Future") + "\n@reference class Future { constructor() {} }";
}

function refuses(source, expression, message) {
    const call = "comptime(" + expression + ")";
    const text = source + "\nexport function probe(): string { return " + call + "; }";
    const result = current.check(
        projectOf({
            library: true,
            modules: [{ instance: "app", module: "entry", logical: "entry.ts", text }, ...graph],
            maps: imports.map(name => ["app", "common:" + name, ["common", name + ".ts"]]),
            ambient: { app: ["lang:all"] },
        }),
    );
    const { refused } = result;
    assert.equal(refused?.length, 1, JSON.stringify(result));
    const [finding] = refused;
    assert.equal(finding.code, "CONST04");
    assert.equal(finding.actual, "Throw");
    assert.equal(text.slice(finding.start, finding.end), call);
    const site = finding.related.at(-1);
    assert.equal(text.slice(site.start, site.end), 'throw new Error("' + message + '");');
}

test("the JSON writer and reader reject an unknown type", () => {
    const source = widened("json", "function jsonCode(t: TypeAst");
    for (const reading of [false, true]) {
        refuses(source, `jsonCode(new Future(), ${reading}).text`, "unknown JSON node");
    }
});

test("the XML writer rejects an unknown field type", () => {
    refuses(widened("xml", "function xmlCode(t: TypeAst"), "xmlCode(new Future(), false).text", "unsupported XML node");
});

test("the SQL condition rejects an unknown expression", () => {
    const source =
        widened("sql", "function condition(e: ExpressionAst") +
        `
function render(e: ExpressionAst | Future): string {
    let args: string[] = [];
    return condition(e, args);
}`;
    refuses(source, "render(new Future())", "expected SQL operation");
});

test("the SQL comparison rejects an unknown operation name", () => {
    refuses(example("sql"), 'comparison("future")', "unsupported SQL operation");
});
