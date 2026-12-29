// Follow the aliases of Production. A class with a role or an operator represents one kind per value.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { constants, parse } from "../architecture/declarations.ts";

const source = join(import.meta.dirname, "../../src/syntax");
const aliases = new Map(),
    classes = new Map(),
    labels = new Map();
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
            const name = value.expression.getText();
            if (!labels.has(name)) {
                labels.set(name, []);
            }
            labels.get(name).push(value.arguments[0].text);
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
        return { name, file, label: "modifiers.role.label", kinds: labels.get("RoutineRole") };
    }
    if (fields.get("label") === "NodeKind") {
        return { name, file, label: "label", kinds: labels.get(name) ?? [] };
    }
    for (const field of ["role", "operator"]) {
        if (fields.has(field)) {
            return { name, file, label: field + ".label", kinds: labels.get(fields.get(field)) };
        }
    }
    return { name, file, label: null, kinds: [name] };
});
