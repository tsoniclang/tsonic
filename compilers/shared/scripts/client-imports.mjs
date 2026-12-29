// Only the development client builder needs TypeScript. Read declarations,
// including re-exports and side-effect imports, in source order.
import ts from "typescript";

export function clientImports(file, bytes) {
    const source = ts.createSourceFile(file, bytes.toString("utf8"), ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
    const imports = [];
    for (const statement of source.statements) {
        if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) {
            continue;
        }
        const specifier = statement.moduleSpecifier;
        if (specifier && ts.isStringLiteral(specifier)) {
            imports.push(specifier.text);
        }
    }
    return imports;
}
