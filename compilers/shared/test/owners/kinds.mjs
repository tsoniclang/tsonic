// Follow the aliases of Production. A class with a role or an operator represents one kind per value.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { constants, nodes, parse } from "../architecture/declarations.ts";

const source = join(import.meta.dirname, "../../src/syntax");
const aliases = new Map(),
    classes = new Map(),
    labels = new Map();

function addLabel(type, label) {
    if (!labels.has(type)) {
        labels.set(type, []);
    }
    labels.get(type).push(label);
}

// A constructor can select the label itself, as LoopExit does for break and continue.
function assignedLabels(type, constructor) {
    for (const assignment of nodes(constructor, ts.isBinaryExpression)) {
        const { left, right, operatorToken } = assignment;
        if (
            operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
            !ts.isPropertyAccessExpression(left) ||
            left.expression.kind !== ts.SyntaxKind.ThisKeyword ||
            left.name.text !== "label" ||
            !ts.isConditionalExpression(right)
        ) {
            continue;
        }
        for (const choice of [right.whenTrue, right.whenFalse]) {
            if (!ts.isStringLiteral(choice)) {
                throw new Error("Unknown label for " + type + ": " + choice.getText());
            }
            addLabel(type, choice.text);
        }
    }
}

function kinds(type) {
    const found = labels.get(type);
    if (!found?.length) {
        throw new Error("Missing node labels for " + type);
    }
    return found;
}

for (const path of readdirSync(source, { recursive: true })) {
    if (!path.endsWith(".ts")) {
        continue;
    }
    const file = "syntax/" + path.slice(0, -3).replaceAll("\\", "/");
    const tree = parse(readFileSync(join(source, path), "utf8"));
    for (const item of tree.statements) {
        if (ts.isTypeAliasDeclaration(item)) {
            aliases.set(item.name.text, item.type);
        } else if (ts.isClassDeclaration(item) && item.name) {
            const fields = new Map();
            for (const member of item.members) {
                if (
                    ts.isPropertyDeclaration(member) &&
                    member.modifiers?.some(m => m.kind === ts.SyntaxKind.ReadonlyKeyword)
                ) {
                    fields.set(member.name.getText(), member.type?.getText());
                }
            }
            if (fields.get("label") === "NodeKind") {
                for (const constructor of item.members.filter(ts.isConstructorDeclaration)) {
                    assignedLabels(item.name.text, constructor);
                }
            }
            classes.set(item.name.text, { file, fields });
        }
    }
    for (const { initializer: value } of constants(tree, true)) {
        if (
            value &&
            ts.isNewExpression(value) &&
            value.arguments?.length === 1 &&
            ts.isStringLiteral(value.arguments[0])
        ) {
            addLabel(value.expression.getText(), value.arguments[0].text);
        }
    }
}

function members(name) {
    const type = aliases.get(name);
    if (!type) {
        return [name];
    }
    return (ts.isUnionTypeNode(type) ? type.types : [type]).flatMap(part => {
        if (!ts.isTypeReferenceNode(part)) {
            throw new Error("Unexpected production " + part.getText());
        }
        return members(part.typeName.getText());
    });
}

export const nodeKinds = members("Production").map(name => {
    const { file, fields } = classes.get(name);
    if (name === "Routine") {
        return { name, file, label: "modifiers.role.label", kinds: kinds("RoutineRole") };
    }
    if (fields.get("label") === "NodeKind") {
        return { name, file, label: "label", kinds: kinds(name) };
    }
    for (const field of ["role", "operator"]) {
        if (fields.has(field)) {
            return { name, file, label: field + ".label", kinds: kinds(fields.get(field)) };
        }
    }
    return { name, file, label: null, kinds: [name] };
});
