import assert from "node:assert/strict";
import ts from "typescript";

export function parse(source: string): ts.SourceFile {
    return ts.createSourceFile("source.ts", source, ts.ScriptTarget.Latest, true);
}

export function constants(source: ts.SourceFile, exported = false) {
    return source.statements
        .filter(ts.isVariableStatement)
        .filter(statement => statement.declarationList.flags & ts.NodeFlags.Const)
        .filter(statement => !exported || statement.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword))
        .flatMap(statement => [...statement.declarationList.declarations]);
}

export function nodes<T extends ts.Node>(source: ts.Node, matches: (node: ts.Node) => node is T): T[] {
    const found: T[] = [];
    function visit(node: ts.Node) {
        if (matches(node)) {
            found.push(node);
        }
        ts.forEachChild(node, visit);
    }
    visit(source);
    return found;
}

export function declaredCodes(source: string) {
    const names = new Set<string>(),
        numbers = new Set<number>();
    for (const declaration of constants(parse(source), true)) {
        const name = /^issue([A-Z]+\d{2})$/.exec(declaration.name.getText())?.[1];
        const value = declaration.initializer;
        assert.ok(name && value && ts.isNewExpression(value), declaration.getText());
        const ctor = value.expression.getText();
        const types = value.typeArguments ?? [];
        assert.ok(
            (ctor === "DiagnosticCode" && !types.length) ||
                (ctor === "Code" &&
                    types.length === 1 &&
                    ts.isTypeReferenceNode(types[0]!) &&
                    ts.isIdentifier(types[0]!.typeName)),
            value.getText(),
        );
        assert.ok(value.arguments?.length === 2);
        const [code, number] = value.arguments;
        assert.ok(code && ts.isStringLiteral(code) && number && ts.isNumericLiteral(number));
        assert.equal(name, code.text, "mismatched code " + name);
        assert.ok(!names.has(name), "duplicate code " + name);
        assert.ok(!numbers.has(Number(number.text)), "duplicate number " + number.text);
        names.add(name);
        numbers.add(Number(number.text));
    }
    assert.ok(names.size > 0, "missing diagnostic declarations");
    return [...names];
}

export function inputCodes(source: string) {
    return nodes(parse(source), ts.isNewExpression)
        .filter(node => node.expression.getText() === "InputIssue")
        .map(node => {
            const code = node.arguments?.[0];
            assert.ok(code && ts.isStringLiteral(code) && /^IN\d{2}$/.test(code.text), node.getText());
            return code.text;
        });
}

export function sentenceCodes(source: string) {
    const codes: string[] = [];
    for (const branch of nodes(parse(source), ts.isIfStatement)) {
        const test = branch.expression;
        if (!ts.isBinaryExpression(test) || test.left.getText() !== "code") {
            continue;
        }
        assert.equal(test.operatorToken.kind, ts.SyntaxKind.EqualsEqualsEqualsToken);
        assert.ok(ts.isStringLiteral(test.right) && /^[A-Z]+\d+$/.test(test.right.text));
        const body = branch.thenStatement;
        assert.ok(ts.isBlock(body) && body.statements.length === 1);
        const returned = body.statements[0];
        assert.ok(returned && ts.isReturnStatement(returned) && returned.expression);
        assert.ok(ts.isStringLiteral(returned.expression) && returned.expression.text.length > 0);
        assert.ok(!codes.includes(test.right.text), "Duplicate diagnostic sentence " + test.right.text);
        codes.push(test.right.text);
    }
    assert.ok(codes.length > 0);
    return codes;
}

// A vocabulary key selects a literal label or a descriptor whose first argument is the label.
export function vocabulary(source: ts.SourceFile) {
    const rows: { receiver: string; key: string; ctor: string; label: string }[] = [];
    for (const branch of nodes(source, ts.isIfStatement)) {
        const call = branch.expression;
        if (
            !ts.isCallExpression(call) ||
            !ts.isPropertyAccessExpression(call.expression) ||
            call.expression.name.text !== "same" ||
            call.arguments.length !== 1
        ) {
            continue;
        }
        const body = branch.thenStatement;
        const statement = ts.isBlock(body) ? body.statements.length === 1 && body.statements[0] : body;
        if (!statement || !ts.isReturnStatement(statement) || !statement.expression) {
            continue;
        }
        const result = statement.expression;
        const ctor = ts.isNewExpression(result) ? result.expression.getText() : "";
        const label = ts.isNewExpression(result) ? result.arguments?.[0] : result;
        if (label && ts.isStringLiteral(label)) {
            rows.push({
                receiver: call.expression.expression.getText(),
                key: call.arguments[0]!.getText(),
                ctor,
                label: label.text,
            });
        }
    }
    return rows;
}
