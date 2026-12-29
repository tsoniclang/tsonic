// Produce editor declarations from a staged Tsonic source package.
// The compiler consumes the unmodified sources. Only packaging uses TS.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const ts = createRequire(new URL("../../../compilers/shared/package.json", import.meta.url))("typescript");

function isPublic(row) {
    return !row.modifiers?.some(
        m => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword,
    );
}

function overloads(rows) {
    const groups = new Map();
    for (const row of rows) {
        if (!ts.isFunctionDeclaration(row) && !ts.isMethodDeclaration(row) && !ts.isConstructorDeclaration(row)) {
            continue;
        }
        const key = spelling(row);
        const group = groups.get(key) ?? { count: 0, hasPublic: false };
        group.count++;
        group.hasPublic ||= isPublic(row);
        groups.set(key, group);
    }
    return groups;
}

function spelling(node) {
    const scope = node.modifiers?.some(m => m.kind === ts.SyntaxKind.StaticKeyword) ? "static " : "";
    return scope + (node.name?.getText() ?? "constructor");
}

// Editing ranges keeps comments, overload order and parameter names intact.
// In particular, there must be no implementation for tsc to discard.
function prepare(file, source) {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const edits = [];
    const edit = (start, end, value) => edits.push({ start, end, value });
    const top = overloads(tree.statements);
    function visit(node, groups) {
        if (ts.isClassDeclaration(node)) {
            const methods = overloads(node.members);
            for (const member of node.members) {
                visit(member, methods);
            }
            return;
        }
        if (
            ts.isTypeReferenceNode(node) &&
            node.typeArguments?.length > 1 &&
            ["borrow", "mut", "origins"].includes(node.typeName.getText())
        ) {
            edit(node.typeArguments[0].end, node.typeArguments.end, "");
            visit(node.typeArguments[0], groups);
            return;
        }
        if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node)) {
            const group = groups.get(spelling(node));
            if (group?.hasPublic && !isPublic(node)) {
                edit(node.getStart(tree, true), node.end, "");
                return;
            }
            if (node.body && group?.count > 1) {
                if (!node.type && !ts.isConstructorDeclaration(node)) {
                    throw Error(file + " needs an explicit result for " + spelling(node));
                }
                const async = node.modifiers?.find(m => m.kind === ts.SyntaxKind.AsyncKeyword);
                if (async) {
                    edit(async.getStart(), async.end, "");
                }
                if (node.asteriskToken) {
                    edit(node.asteriskToken.getStart(), node.asteriskToken.end, "");
                }
                if (ts.isFunctionDeclaration(node)) {
                    const keyword = node.getChildren().find(n => n.kind === ts.SyntaxKind.FunctionKeyword);
                    edit(keyword.getStart(), keyword.getStart(), "declare ");
                }
                for (const input of node.parameters) {
                    if (input.initializer) {
                        if (!input.type) {
                            throw Error(file + " needs an explicit parameter type");
                        }
                        edit(input.name.end, input.name.end, "?");
                        edit(input.type.end, input.end, "");
                    }
                }
                edit(node.body.getStart(), node.body.end, ";");
            }
            for (const input of node.parameters) {
                if (input.type) {
                    visit(input.type, groups);
                }
            }
            if (node.type) {
                visit(node.type, groups);
            }
            return;
        }
        if (!ts.isBlock(node)) {
            ts.forEachChild(node, child => visit(child, groups));
        }
    }
    visit(tree, top);
    for (const { start, end, value } of edits.sort((a, b) => b.start - a.start)) {
        source = source.slice(0, start) + value + source.slice(end);
    }
    return source;
}

export function declarations(folder, out = join(folder, "types")) {
    const rootDir = resolve(folder, "src");
    const files = readdirSync(rootDir, { recursive: true })
        .filter(name => name.endsWith(".ts"))
        .sort();
    if (!files.length) {
        throw Error("Missing Tsonic sources in " + rootDir);
    }
    const outputs = new Map();
    const sources = new Map();
    for (const name of files) {
        const path = join(rootDir, name);
        const text = readFileSync(path, "utf8");
        if (name.endsWith(".d.ts")) {
            outputs.set(name, text);
        } else {
            sources.set(path, prepare(path, text));
        }
    }
    const options = {
        rootDir,
        outDir: resolve(out),
        declaration: true,
        emitDeclarationOnly: true,
        noLib: true,
        noResolve: true,
        types: [],
        target: ts.ScriptTarget.ESNext,
        module: ts.ModuleKind.ESNext,
        moduleDetection: ts.ModuleDetectionKind.Force,
    };
    const host = ts.createCompilerHost(options);
    host.readFile = path => sources.get(path);
    host.writeFile = (file, text) => outputs.set(relative(options.outDir, file), text);
    const program = ts.createProgram([...sources.keys()], options, host);
    const result = program.emit();
    if (result.emitSkipped || result.diagnostics.length) {
        throw Error(ts.formatDiagnostics(result.diagnostics, host) || "No declarations emitted");
    }
    for (const file of files) {
        const name = file.endsWith(".d.ts") ? file : file.slice(0, -3) + ".d.ts";
        const text = outputs.get(name);
        if (!text) {
            throw Error("Missing declaration for " + file);
        }
        const tree = ts.createSourceFile(name, text, ts.ScriptTarget.Latest);
        if (tree.parseDiagnostics.length) {
            throw Error(ts.formatDiagnostics(tree.parseDiagnostics, host));
        }
    }
    for (const [name, text] of outputs) {
        const file = join(out, name);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
    }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
    if (process.argv.length !== 3) {
        throw Error("Usage: node tools/release/src/editor.mjs PACKAGE");
    }
    declarations(resolve(process.argv[2]));
}
