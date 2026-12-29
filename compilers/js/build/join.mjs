import { posix } from "node:path";
import ts from "typescript";

// One JavaScript module with the contents of several. Each of them becomes a function that is called once and gives its
// exports, and a function stands behind those that it imports. `read` gives the text of a module by its path, and `exported`
// the names of each module that the result has.
export async function join(exported, read) {
    const parts = new Map(),
        text = [];
    const load = async path => {
        if (parts.has(path)) {
            if (parts.get(path) === null) {
                throw new Error("Modules import each other: " + path);
            }
            return parts.get(path);
        }
        parts.set(path, null);
        const { body, exports } = await scope(path, await read(path), load),
            name = "part" + text.length;
        text.push(
            "const " +
                name +
                " = (() => {\n" +
                body +
                "return { " +
                [...exports].map(([key, value]) => key + ": " + value).join(", ") +
                " };\n})();\n",
        );
        const part = { name, names: [...exports.keys()] };
        parts.set(path, part);
        return part;
    };
    for (const [path, names] of exported) {
        const part = await load(path);
        text.push("export const { " + names.join(", ") + " } = " + part.name + ";\n");
    }
    return text.join("");
}

// The statements of a module without its imports and exports, and its exports with the expression of each.
async function scope(path, source, load) {
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS),
        exports = new Map(),
        body = [];
    const from = async statement => await load(posix.join(posix.dirname(path), statement.moduleSpecifier.text));
    for (const statement of file.statements) {
        const text = source.slice(statement.getStart(file), statement.end);
        if (ts.isImportDeclaration(statement)) {
            const part = await from(statement),
                bindings = statement.importClause.namedBindings;
            if (ts.isNamespaceImport(bindings)) {
                body.push("const " + bindings.name.text + " = " + part.name + ";");
            } else {
                const names = bindings.elements.map(row =>
                    row.propertyName === undefined ? row.name.text : row.propertyName.text + ": " + row.name.text,
                );
                body.push("const { " + names.join(", ") + " } = " + part.name + ";");
            }
        } else if (ts.isExportDeclaration(statement)) {
            const part = statement.moduleSpecifier === undefined ? null : await from(statement),
                clause = statement.exportClause;
            const rows =
                clause === undefined
                    ? part.names.map(name => [name, name])
                    : clause.elements.map(row => [row.name.text, (row.propertyName ?? row.name).text]);
            for (const [name, value] of rows) {
                exports.set(name, part === null ? value : part.name + "." + value);
            }
        } else if (statement.modifiers?.[0]?.kind === ts.SyntaxKind.ExportKeyword) {
            const names = ts.isVariableStatement(statement)
                ? statement.declarationList.declarations.map(row => row.name)
                : [statement.name];
            if (!names.every(name => name !== undefined && ts.isIdentifier(name))) {
                throw new Error("Unexpected export in " + path);
            }
            for (const { text: name } of names) {
                exports.set(name, name);
            }
            body.push(text.slice("export ".length));
        } else {
            body.push(text);
        }
    }
    return { body: body.map(line => line + "\n").join(""), exports };
}
