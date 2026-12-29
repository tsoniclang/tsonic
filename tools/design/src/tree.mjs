import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import ts from "typescript";

export const markdown = name => /\.(?:md|markdown|mdown|mkd)$/i.test(name);

export function assertSkeleton(root, names) {
    for (const name of names) {
        if (markdown(name)) {
            throw Error(join(root, name) + ":1 <file> rule 2 Markdown belongs in the high-level design");
        }
    }
}

export function checkDesignDirectory(root) {
    if (existsSync(root)) {
        const files = readdirSync(root, { recursive: true, withFileTypes: true })
            .filter(entry => !entry.isDirectory())
            .map(entry => posix.relative(root, join(entry.parentPath, entry.name)));
        assertSkeleton(root, files);
    }
}

// Keep one module namespace. Only the input directories change, so
// ordinary relative imports still resolve from the common root.
export function sourceTree(source) {
    const split = source.lastIndexOf(":");
    if (split === -1 || (split === 1 && /^[a-z]:[\\/]/i.test(source))) {
        return { root: source, folders: [""] };
    }
    const root = source.slice(0, split);
    const folders = source.slice(split + 1).split(",");
    if (!root || folders.some(name => !/^[\w-]+$/.test(name)) || new Set(folders).size !== folders.length) {
        throw Error("Expected a root and distinct source folder names in " + source);
    }
    return { root, folders: folders.sort() };
}

export function sourceFiles({ root, folders }, read = files) {
    const result = new Map();
    for (const folder of folders) {
        for (const [name, text] of read(join(root, folder))) {
            result.set(posix.join(folder, name), text);
        }
    }
    return result;
}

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

// The writer build supplies just this module. The checked tree wins over
// the platform, independently for source and design at each revision.
export function suppliedFormat({ name, grouped }, parsed) {
    if (!["js", "rust", "csharp", "mojo"].includes(name)) {
        return;
    }
    const path = grouped ? "src/platform/format.ts" : "platform/format.ts";
    return parsed.has(path) ? undefined : path;
}

// No resolution against the checkout, the opposite tree or node_modules.
export function componentModule(request, command) {
    if (command && request.startsWith("@command/")) {
        return ["command", request.slice("@command/".length) + ".ts"];
    }
    return ["shared", request.slice(1) + ".ts"];
}

// Native host modules replace frontend/platform siblings at packaging.
// Keep the written host path for diagnostics and prefer any local replacement.
export function platformSibling(owner, file, request, hasLocal) {
    if ((owner !== "rust" && owner !== "mojo") || posix.dirname(file) !== "host") {
        return;
    }
    const path = modulePath(file, request);
    if (!path || posix.dirname(path) !== "host" || hasLocal(path)) {
        return;
    }
    return "platform/" + posix.basename(path);
}

export function tree(input, shared, command, owner) {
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
    const units = new Map(parsed);
    function include(owner, modules) {
        for (const [path, text] of modules ?? []) {
            const name = "@" + owner + "/" + path;
            units.set(name, ts.createSourceFile(name, text, options.target, true));
        }
    }
    include("shared", shared);
    include("command", command);
    const host = {
        getSourceFile: name => units.get(name),
        getDefaultLibFileName: () => "",
        getCurrentDirectory: () => "",
        useCaseSensitiveFileNames: () => true,
        getCanonicalFileName: name => name,
        getNewLine: () => "\n",
        readFile: name => units.get(name)?.text,
        fileExists: name => units.has(name),
        resolveModuleNames: (requests, file) =>
            requests.map(request => {
                const sibling = platformSibling(owner, file, request, path => units.has(path));
                const name = sibling
                    ? "@shared/" + sibling
                    : request.startsWith("@")
                      ? "@" + componentModule(request, command).join("/")
                      : modulePath(file, request);
                return units.has(name) ? { resolvedFileName: name, extension: ts.Extension.Ts } : undefined;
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

export const attribute = node =>
    ts.isExpressionStatement(node) &&
    ts.isCallExpression(node.expression) &&
    ts.isIdentifier(node.expression.expression) &&
    node.expression.expression.text === "attr";
