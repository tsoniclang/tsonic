// The calls and literal results in the attributes of an example.
import { createRequire } from "node:module";

const ts = createRequire(new URL("../../compilers/shared/package.json", import.meta.url))("typescript");

const special = { Infinity: "(1.0 / 0.0)", NaN: "(0.0 / 0.0)" };

// A literal as it is written in a program, so that no digit of a number is lost. `number` is its value as a
// float, and `items` has the parts of a list.
function literal(node) {
    if (ts.isArrayLiteralExpression(node)) {
        return { items: node.elements.map(literal) };
    }
    if (ts.isStringLiteral(node)) {
        return { text: JSON.stringify(node.text) };
    }
    if (ts.isNumericLiteral(node)) {
        return { text: node.getText(), number: Number(node.text) };
    }
    if (ts.isBigIntLiteral(node)) {
        return { text: node.text.slice(0, -1) };
    }
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) {
        const { text, number } = literal(node.operand);
        return {
            text: number === Infinity ? "(-1.0 / 0.0)" : "-" + text,
            number: number === undefined ? undefined : -number,
        };
    }
    if (ts.isIdentifier(node) && Object.hasOwn(special, node.text)) {
        return { text: special[node.text], number: Number(node.text) };
    }
    if ([ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(node.kind)) {
        return { text: node.getText() };
    }
    throw new Error("Arguments and results are literals. Another caller belongs into a project with commands.");
}

function expressionOf(text) {
    const source = ts.createSourceFile("example.mjs", "(" + text + ")", ts.ScriptTarget.Latest, true);
    if (source.parseDiagnostics.length || source.statements.length !== 1) {
        throw new Error("Invalid expression " + text);
    }
    return source.statements[0].expression.expression;
}

// One row for each call. `wait` takes the result of a task. `gives.items` compares the items of one result.
export function callsOf({ call, gives, throws }) {
    const expression = expressionOf(call);
    const list = ts.isArrayLiteralExpression(expression);
    const items = list ? expression.elements : [expression];
    const answer = gives === undefined ? undefined : literal(expressionOf(gives));
    const spread = items.length === 1 && ts.isSpreadElement(items[0]);
    if (!items.length) {
        throw new Error("Expected at least one call");
    }
    if (list && gives !== undefined && (!answer.items || (!spread && answer.items.length !== items.length))) {
        throw new Error("Expected one answer per call");
    }
    return items.map((item, i) => {
        const value = spread ? item.expression : item;
        const wait = ts.isAwaitExpression(value);
        const call = wait ? value.expression : value;
        if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) {
            throw new Error(
                "Expected a call of an exported function. Another caller belongs into a project with commands.",
            );
        }
        const inputs = call.arguments.map(node => literal(node).text);
        const given = list && !spread && gives !== undefined ? answer.items[i] : answer;
        return { name: call.expression.text, wait, inputs, gives: given, throws };
    });
}

export function importsOf(text) {
    return ts.preProcessFile(text).importedFiles.map(file => file.fileName);
}
