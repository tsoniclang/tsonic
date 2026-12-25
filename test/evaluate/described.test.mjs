import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "../cases/current.mjs";
import { projectOf } from "../cases/read.mjs";
import { textOf } from "../cases/text.mjs";

// A program cannot construct the language's reserved AST variants. Widen only the helper input in a
// private copy of the example so that the test runs the example's own dispatch and fallback.
function widened(file, parameter) {
    const source = textOf({ file: "ast/" + file + ".tsonic.ts" });
    assert.equal(source.split(parameter).length, 2);
    return source.replace(parameter, parameter + " | Future") + "\n@reference class Future { constructor() {} }";
}

function refuses(source, expression, message) {
    const call = "comptime(" + expression + ")";
    const text = source + "\nexport function probe(): string { return " + call + "; }";
    const { refused } = current.check(projectOf({ source: text, library: true }));
    assert.equal(refused?.length, 1);
    const [finding] = refused;
    assert.equal(finding.code, "CONST04");
    assert.equal(finding.actual, "Throw");
    assert.equal(text.slice(finding.start, finding.end), call);
    const site = finding.related.at(-1);
    assert.equal(text.slice(site.start, site.end), 'throw new Error("' + message + '");');
}

test("the JSON writer and reader reject an unknown type", () => {
    const source = widened("json", "function jsonCode(t: TypeAst");
    for (const reading of [false, true]) refuses(source, `jsonCode(new Future(), ${reading}).text`, "unknown JSON node");
});

test("the XML writer rejects an unknown field type", () => {
    refuses(widened("xml", "function xmlCode(t: TypeAst"), "xmlCode(new Future(), false).text", "unsupported XML node");
});

test("the SQL condition rejects an unknown expression", () => {
    const source = widened("sql", "function condition(e: ExpressionAst") + `
function render(e: ExpressionAst | Future): string {
    let args: string[] = [];
    return condition(e, args);
}`;
    refuses(source, "render(new Future())", "expected SQL operation");
});

test("the SQL comparison rejects an unknown operation name", () => {
    refuses(textOf({ file: "ast/sql.tsonic.ts" }), 'comparison("future")', "unsupported SQL operation");
});
