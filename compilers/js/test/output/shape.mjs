import assert from "node:assert/strict";
import ts from "typescript";

// Two descriptions of a module in one form: of the generated objects, and of the printed text as TypeScript's parser reads it.
// A binding is described by the number of its declaration, so a wrong or captured name gives a different description.
const bits = new DataView(new ArrayBuffer(8));
export function floatValue({ high, low, single }) {
    if (single) {
        bits.setUint32(0, low);
        return bits.getFloat32(0);
    }
    bits.setUint32(0, high);
    bits.setUint32(4, low);
    return bits.getFloat64(0);
}
export const wideValue = ({ high, low, signed }) => {
    const value = (BigInt(high) << 32n) | BigInt(low);
    return signed ? BigInt.asIntN(64, value) : value;
};

const number = value => {
    if (Number.isNaN(value)) {
        return ["/", ["number", "0"], ["number", "0"]];
    }
    if (value < 0 || Object.is(value, -0)) {
        return negated(-value);
    }
    if (value === Infinity) {
        return ["/", ["number", "1"], ["number", "0"]];
    }
    return ["number", String(value)];
};
// -Infinity is written as -1 / 0, which JavaScript reads as (-1) / 0.
const negated = value =>
    value === Infinity
        ? ["/", ["prefix", "-", ["number", "1"]], ["number", "0"]]
        : ["prefix", "-", ["number", String(value)]];
const big = value => (value < 0n ? ["prefix", "-", ["bigint", String(-value)]] : ["bigint", String(value)]);

function numbering() {
    const numbers = new Map();
    return key => {
        if (!numbers.has(key)) {
            numbers.set(key, numbers.size);
        }
        return numbers.get(key);
    };
}

function expectedMaybe(state, row) {
    return row === null ? null : expectedExpression(state, row);
}

function expectedMark(state, own) {
    return own === null ? null : state.label(own);
}

function expectedRoutine(state, row) {
    const last = row.body.at(-1);
    const body = last?.kind === "return" && last.value === null ? row.body.slice(0, -1) : row.body;
    return [row.star, row.parameters.map(state.number_), expectedBlock(state, body)];
}

function expectedExpression(state, row) {
    switch (row.kind) {
        case "reference":
            return ["name", state.number_(row.binding)];
        case "imul":
            return ["member", ["global", "Math"], "imul"];
        case "nothing":
            return row.empty ? ["void"] : ["null"];
        case "this":
            return ["this"];
        case "text":
            return ["text", row.value];
        case "truth":
            return [row.value];
        case "integer":
            return number(row.negative && row.magnitude !== 0 ? -row.magnitude : row.magnitude);
        case "wide":
            return big(wideValue(row));
        case "float":
            return number(floatValue(row));
        case "member":
            return ["member", expectedExpression(state, row.object), row.name];
        case "element":
            return row.index.kind === "text"
                ? ["member", expectedExpression(state, row.object), row.index.value]
                : ["element", expectedExpression(state, row.object), expectedExpression(state, row.index)];
        case "invoke":
            return [
                "call",
                expectedExpression(state, row.callee),
                row.inputs.map(value => expectedExpression(state, value)),
            ];
        case "create":
            return [
                "new",
                row.binding === null ? ["global", "Array"] : ["name", state.number_(row.binding)],
                row.inputs.map(value => expectedExpression(state, value)),
            ];
        case "unary":
            return ["prefix", row.operator, expectedExpression(state, row.operand)];
        case "binary":
            return [row.operator, expectedExpression(state, row.left), expectedExpression(state, row.right)];
        case "choice":
            return [
                "?",
                expectedExpression(state, row.test),
                expectedExpression(state, row.yes),
                expectedExpression(state, row.no),
            ];
        case "assign":
            return ["=", expectedExpression(state, row.target), expectedExpression(state, row.value)];
        case "sequence":
            return row.items.map(value => expectedExpression(state, value)).reduce((left, right) => [",", left, right]);
        case "array":
            return ["array", row.items.map(value => expectedExpression(state, value))];
        case "object":
            return ["object", row.fields.map(field => [field.name, expectedExpression(state, field.value)])];
        case "arrow":
            return ["arrow", ...expectedRoutine(state, row)];
        case "anonymous":
            return ["function", ...expectedRoutine(state, row)];
        case "yield":
            return ["yield", expectedExpression(state, row.value)];
    }
    throw Error("Unknown expression " + row.kind);
}

function expectedStatement(state, row) {
    switch (row.kind) {
        case "evaluate":
            return ["evaluate", expectedExpression(state, row.value)];
        case "constant":
            return ["const", state.number_(row.binding), expectedExpression(state, row.value)];
        case "variable":
            return ["let", state.number_(row.binding), expectedMaybe(state, row.value)];
        case "return":
            return ["return", expectedMaybe(state, row.value)];
        case "raise":
            return ["throw", expectedExpression(state, row.value)];
        case "if":
            return [
                "if",
                expectedExpression(state, row.test),
                expectedBlock(state, row.yes),
                row.no === null ? null : expectedBlock(state, row.no),
            ];
        case "do":
            return [
                "do",
                expectedMark(state, row.label),
                expectedBlock(state, row.body),
                expectedExpression(state, row.test),
            ];
        case "repeat": {
            const forever = row.step === null && row.test?.kind === "truth" && row.test.value;
            return [
                "loop",
                expectedMark(state, row.label),
                forever ? null : expectedMaybe(state, row.test),
                expectedMaybe(state, row.step),
                expectedBlock(state, row.body),
            ];
        }
        case "break":
        case "continue":
            return [row.kind, expectedMark(state, row.label)];
        case "group":
            return ["block", expectedMark(state, row.label), expectedBlock(state, row.body)];
        case "protect": {
            const body = expectedBlock(state, row.body);
            const binding = row.binding ? state.number_(row.binding) : null;
            return [
                "try",
                body,
                binding,
                row.handler && expectedBlock(state, row.handler),
                row.finalizer && expectedBlock(state, row.finalizer),
            ];
        }
    }
    throw Error("Unknown statement " + row.kind);
}

function expectedBlock(state, rows) {
    for (const row of rows) {
        if (row.kind === "constant" || row.kind === "variable") {
            state.number_(row.binding);
        }
    }
    return rows.map(row => expectedStatement(state, row));
}

export function expected(items) {
    const state = { number_: numbering(), label: numbering() };
    for (const row of items) {
        if (["function", "constant", "import"].includes(row.kind)) {
            state.number_(row.binding);
        }
    }
    return items.map(row => {
        switch (row.kind) {
            case "function":
                return ["function", state.number_(row.binding), ...expectedRoutine(state, row)];
            case "constant":
                return ["const", state.number_(row.binding), expectedExpression(state, row.value)];
            case "import":
                return ["import", row.specifier, row.name, state.number_(row.binding)];
            case "export":
                return ["export", state.number_(row.binding), row.name];
            case "reexport":
                return ["reexport", row.specifier, row.name, row.exported];
        }
        throw Error("Unknown item " + row.kind);
    });
}

const S = ts.SyntaxKind;

function list(nodes) {
    return Array.from(nodes);
}

function spelled(node) {
    return ts.tokenToString(node);
}

// Scopes hold the number of each declaration.
function child(state, outer, names) {
    const own = new Map(
        names.map(name => {
            const entry = [name, state.count];
            state.count += 1;
            return entry;
        }),
    );
    if (own.size !== names.length) {
        throw Error("Declared twice in one scope: " + names);
    }
    return { find: name => (own.has(name) ? own.get(name) : outer?.find(name)) };
}

function declared(statements) {
    return list(statements).flatMap(row =>
        row.kind === S.VariableStatement
            ? row.declarationList.declarations.map(d => d.name.text)
            : row.kind === S.FunctionDeclaration || row.kind === S.ClassDeclaration
              ? [row.name.text]
              : row.kind === S.ImportDeclaration
                ? row.importClause.namedBindings.elements.map(e => e.name.text)
                : [],
    );
}

function routine(state, node, scope) {
    const inside = child(
        state,
        scope,
        list(node.parameters).map(p => p.name.text),
    );
    const parameters = list(node.parameters).map(p => inside.find(p.name.text));
    const body =
        node.body.kind === S.Block
            ? block(state, node.body, inside, new Map())
            : [["return", expression(state, node.body, inside)]];
    return [Boolean(node.asteriskToken), parameters, body];
}

function expression(state, node, scope) {
    const sub = other => expression(state, other, scope);
    const maybe = other => (other === undefined ? null : sub(other));
    switch (node.kind) {
        case S.ParenthesizedExpression:
            return sub(node.expression);
        case S.Identifier: {
            const number_ = scope.find(node.text);
            return number_ === undefined ? ["global", node.text] : ["name", number_];
        }
        case S.NullKeyword:
            return ["null"];
        case S.ThisKeyword:
            return ["this"];
        case S.TrueKeyword:
            return [true];
        case S.FalseKeyword:
            return [false];
        case S.VoidExpression:
            return ["void"];
        case S.StringLiteral:
            return ["text", node.text];
        case S.RegularExpressionLiteral:
            return ["pattern", node.text];
        case S.NumericLiteral:
            return ["number", String(Number(node.text))];
        case S.BigIntLiteral:
            return ["bigint", node.text.slice(0, -1)];
        case S.PropertyAccessExpression:
            return ["member", sub(node.expression), node.name.text];
        case S.ElementAccessExpression:
            return node.argumentExpression.kind === S.StringLiteral
                ? ["member", sub(node.expression), node.argumentExpression.text]
                : ["element", sub(node.expression), sub(node.argumentExpression)];
        case S.CallExpression:
            return ["call", sub(node.expression), list(node.arguments).map(sub)];
        case S.NewExpression:
            return ["new", sub(node.expression), list(node.arguments).map(sub)];
        case S.SpreadElement:
            return ["spread", sub(node.expression)];
        case S.PostfixUnaryExpression:
            return ["postfix", spelled(node.operator), sub(node.operand)];
        case S.PrefixUnaryExpression:
            return ["prefix", spelled(node.operator), sub(node.operand)];
        case S.TypeOfExpression:
            return ["prefix", "typeof", sub(node.expression)];
        case S.ConditionalExpression:
            return ["?", sub(node.condition), sub(node.whenTrue), sub(node.whenFalse)];
        case S.BinaryExpression:
            return chain(state, node, scope);
        case S.ArrayLiteralExpression:
            return ["array", list(node.elements).map(sub)];
        case S.ObjectLiteralExpression: {
            const fields = [];
            for (const { name, initializer } of node.properties) {
                const plain = name.kind === S.ComputedPropertyName ? null : name.text;
                if (plain === "__proto__") {
                    if (
                        fields.length !== 0 ||
                        !ts.isCallExpression(initializer) ||
                        initializer.arguments.length !== 1 ||
                        !ts.isPropertyAccessExpression(initializer.expression) ||
                        !ts.isIdentifier(initializer.expression.expression) ||
                        initializer.expression.expression.text !== "Object" ||
                        initializer.expression.name.text !== "getPrototypeOf"
                    ) {
                        throw Error("A field sets the prototype");
                    }
                    fields.push(["prototype", sub(initializer.arguments[0])]);
                    continue;
                }
                fields.push([plain ?? name.expression.text, sub(initializer)]);
            }
            return ["object", fields];
        }
        case S.ArrowFunction:
            return ["arrow", ...routine(state, node, scope)];
        case S.FunctionExpression:
            return ["function", ...routine(state, node, scope)];
        case S.AwaitExpression:
            return ["await", sub(node.expression)];
        case S.YieldExpression:
            return ["yield", maybe(node.expression)];
    }
    throw Error("Unexpected " + S[node.kind]);
}

function chain(state, node, scope) {
    const open = [];
    let first = node;
    for (; first.kind === S.BinaryExpression; first = first.left) {
        open.push(first);
    }
    return open.reduceRight(
        (left, row) => {
            const op = spelled(row.operatorToken.kind);
            const right = expression(state, row.right, scope);
            // Compare a compound assignment using the original binding on both sides.
            if (["+=", "-=", "*=", "/=", "%=", "**=", "<<=", ">>=", ">>>=", "&=", "|=", "^=", "??="].includes(op)) {
                return ["=", left, [op.slice(0, -1), left, right]];
            }
            return [op, left, right];
        },
        expression(state, first, scope),
    );
}

function block(state, node, outer, labelled) {
    const scope = child(state, outer, declared(node.statements));
    return list(node.statements).map(row => statement(state, row, scope, labelled));
}

function statement(state, node, scope, labelled, mark = null) {
    const value = other => (other === undefined ? null : expression(state, other, scope));
    const inner = other =>
        other === undefined
            ? null
            : other.kind === S.Block
              ? block(state, other, scope, labelled)
              : [statement(state, other, scope, labelled)];
    switch (node.kind) {
        case S.ClassDeclaration:
            return [
                "class",
                scope.find(node.name.text),
                list(node.members).map(member => {
                    if (member.kind === S.Constructor) {
                        return ["constructor", ...routine(state, member, scope)];
                    }
                    const key =
                        member.name.kind === S.ComputedPropertyName ? value(member.name.expression) : member.name.text;
                    if (member.kind === S.PropertyDeclaration) {
                        return ["field", key, value(member.initializer)];
                    }
                    if (member.kind === S.MethodDeclaration) {
                        return ["method", key, ...routine(state, member, scope)];
                    }
                    throw Error("Unexpected class member " + S[member.kind]);
                }),
            ];
        case S.SwitchStatement: {
            const clauses = list(node.caseBlock.clauses);
            const cases = child(state, scope, declared(clauses.flatMap(clause => list(clause.statements))));
            return [
                "switch",
                mark,
                value(node.expression),
                clauses.map(clause => [
                    clause.expression === undefined ? null : expression(state, clause.expression, cases),
                    list(clause.statements).map(row => statement(state, row, cases, labelled)),
                ]),
            ];
        }
        case S.ExpressionStatement:
            return ["evaluate", value(node.expression)];
        case S.VariableStatement: {
            const [{ name, initializer }] = node.declarationList.declarations;
            return [
                node.declarationList.flags & ts.NodeFlags.Const ? "const" : "let",
                scope.find(name.text),
                value(initializer),
            ];
        }
        case S.ReturnStatement:
            return ["return", value(node.expression)];
        case S.ThrowStatement:
            return ["throw", value(node.expression)];
        case S.IfStatement:
            return ["if", value(node.expression), inner(node.thenStatement), inner(node.elseStatement)];
        case S.DoStatement:
            return ["do", mark, inner(node.statement), value(node.expression)];
        case S.WhileStatement:
            return [
                "loop",
                mark,
                node.expression.kind === S.TrueKeyword ? null : value(node.expression),
                null,
                inner(node.statement),
            ];
        case S.ForOfStatement: {
            const [{ name }] = node.initializer.declarations;
            const local = child(state, scope, [name.text]);
            return [
                node.awaitModifier ? "for await" : "for of",
                mark,
                local.find(name.text),
                value(node.expression),
                block(state, node.statement, local, labelled),
            ];
        }
        case S.ForStatement:
            return ["loop", mark, value(node.condition), value(node.incrementor), inner(node.statement)];
        case S.BreakStatement:
            return ["break", node.label ? labelled.get(node.label.text) : null];
        case S.ContinueStatement:
            return ["continue", node.label ? labelled.get(node.label.text) : null];
        case S.LabeledStatement: {
            const own = state.labels++;
            return statement(state, node.statement, scope, new Map([...labelled, [node.label.text, own]]), own);
        }
        case S.Block:
            return ["block", mark, block(state, node, scope, labelled)];
        case S.TryStatement: {
            const body = inner(node.tryBlock);
            const clause = node.catchClause;
            if (!clause) {
                return ["try", body, null, null, inner(node.finallyBlock)];
            }
            const name = clause.variableDeclaration?.name.text;
            const caught = name === undefined ? scope : child(state, scope, [name]);
            return [
                "try",
                body,
                name === undefined ? null : caught.find(name),
                block(state, clause.block, caught, labelled),
                inner(node.finallyBlock),
            ];
        }
    }
    throw Error("Unexpected " + S[node.kind]);
}

export function parsed(text) {
    const file = ts.createSourceFile("printed.mjs", text, ts.ScriptTarget.ESNext, false, ts.ScriptKind.JS);
    const [problem] = file.parseDiagnostics;
    if (problem) {
        throw Error(
            ts.flattenDiagnosticMessageText(problem.messageText, "\n") +
                " at " +
                text.slice(problem.start - 30, problem.start + 30),
        );
    }
    const state = { count: 0, labels: 0 };
    const scope = child(state, null, declared(file.statements));
    return list(file.statements).map(row => {
        if (row.kind === S.FunctionDeclaration) {
            return ["function", scope.find(row.name.text), ...routine(state, row, scope)];
        }
        if (row.kind === S.ImportDeclaration) {
            const [link] = row.importClause.namedBindings.elements;
            return [
                "import",
                row.moduleSpecifier.text,
                (link.propertyName ?? link.name).text,
                scope.find(link.name.text),
            ];
        }
        if (row.kind === S.ExportDeclaration) {
            const [link] = row.exportClause.elements;
            const name = (link.propertyName ?? link.name).text;
            return row.moduleSpecifier
                ? ["reexport", row.moduleSpecifier.text, name, link.name.text]
                : ["export", scope.find(name), link.name.text];
        }
        return statement(state, row, scope, new Map());
    });
}

// The native text iterator advances the UTF-16 index, even on continue.
export function checkScalarIteration(text) {
    assert.match(text, /for \(const ([$\w]+) of [^\n]+\) \{\s+const [$\w]+ = \1\.codePointAt\(0\);/);
    assert.equal(text.match(/\.codePointAt\(/g)?.length, 1);
}
