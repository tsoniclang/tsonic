import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import ts from "typescript";

export function files(root) {
    const entries = readdirSync(root, { recursive: true, withFileTypes: true });
    const names = entries
        .filter(e => e.isFile() && e.name.endsWith(".ts"))
        .map(e => posix.relative(root, join(e.parentPath, e.name)))
        .sort();
    if (!names.length) {
        throw Error(root + " contains no TypeScript files");
    }
    return new Map(names.map(name => [name, readFileSync(join(root, name), "utf8")]));
}

export function modulePath(file, request) {
    if (!request.startsWith(".")) {
        return undefined;
    }
    const path = posix.join(posix.dirname(file), request);
    return path.endsWith(".ts") ? path : path.replace(/\.js$/, "") + ".ts";
}

// No resolution against the checkout, the opposite tree or node_modules.
export function tree(input) {
    const options = { target: ts.ScriptTarget.Latest, noLib: true, types: [], skipLibCheck: true };
    const parsed = new Map();
    for (const [name, text] of input) {
        const unit = ts.createSourceFile(name, text, options.target, true);
        const error = unit.parseDiagnostics[0];
        if (error) {
            const line = unit.getLineAndCharacterOfPosition(error.start).line + 1;
            throw Error(`${name}:${line} <file> ${ts.flattenDiagnosticMessageText(error.messageText, " ")}`);
        }
        parsed.set(name, unit);
    }
    const host = {
        getSourceFile: name => parsed.get(name),
        getDefaultLibFileName: () => "",
        getCurrentDirectory: () => "",
        useCaseSensitiveFileNames: () => true,
        getCanonicalFileName: name => name,
        getNewLine: () => "\n",
        readFile: name => input.get(name),
        fileExists: name => input.has(name),
        resolveModuleNames: (requests, file) =>
            requests.map(request => {
                const name = modulePath(file, request);
                return parsed.has(name) ? { resolvedFileName: name, extension: ts.Extension.Ts } : undefined;
            }),
    };
    const program = ts.createProgram([...parsed.keys()], options, host);
    return { parsed, checker: program.getTypeChecker() };
}

export function target(checker, node) {
    let symbol = checker.getSymbolAtLocation(node);
    if (symbol?.flags & ts.SymbolFlags.Alias) {
        symbol = checker.getAliasedSymbol(symbol);
    }
    return symbol;
}

export const has = (node, kind) => node.modifiers?.some(m => m.kind === kind) ?? false;
export const exposed = node =>
    has(node, ts.SyntaxKind.ExportKeyword) || ts.isExportDeclaration(node) || ts.isExportAssignment(node);
export const visible = node =>
    ts.isConstructorDeclaration(node) ||
    (!has(node, ts.SyntaxKind.PrivateKeyword) && !(node.name && ts.isPrivateIdentifier(node.name)));
export const fn = node =>
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isAccessor(node) ||
    ts.isConstructorDeclaration(node);
export const nameOf = node =>
    ts.isConstructorDeclaration(node)
        ? "constructor"
        : ts.isVariableStatement(node)
          ? node.declarationList.declarations.map(d => d.name.getText()).join(",")
          : (node.name?.getText() ?? ts.SyntaxKind[node.kind]);
