import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { fn, modulePath, target } from "./tree.mjs";
import { children, enclosing, problem, records } from "./contract.mjs";

function imports(items, locate, mark) {
    for (const row of items) {
        if (!(ts.isImportDeclaration(row) || ts.isExportDeclaration(row)) || !row.moduleSpecifier) {
            continue;
        }
        const file = locate(row.moduleSpecifier.text);
        if (!file) {
            continue;
        }
        const names = row.importClause?.namedBindings ?? row.exportClause;
        if (row.importClause?.name) {
            mark(file, "default");
        }
        if (names?.elements) {
            for (const item of names.elements) {
                mark(file, (item.propertyName ?? item.name).text);
            }
        } else if (names || ts.isExportDeclaration(row)) {
            mark(file, "*");
        }
    }
}

function visitFiles(folder, consume) {
    if (!existsSync(folder)) {
        return;
    }
    for (const item of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, item.name);
        if (item.isDirectory() && ![".temp", "node_modules", "dist", "design", "corpus"].includes(item.name)) {
            visitFiles(path, consume);
        } else if (item.isFile() && /\.(?:ts|mts|mjs|js)$/.test(path)) {
            consume(path);
        }
    }
}

// Include imports from tests and other components without loading or executing those projects.
function clients(component, mark) {
    const dir = resolve(component.location),
        base = component.grouped ? dir : dirname(dir);
    const folders = [join(base, "test")];
    if (component.name === "shared" && dirname(base) === resolve("compilers")) {
        for (const compiler of readdirSync(dirname(base), { withFileTypes: true })) {
            if (compiler.isDirectory() && join(dirname(base), compiler.name) !== base) {
                folders.push(join(dirname(base), compiler.name, "src"), join(dirname(base), compiler.name, "test"));
            }
        }
        folders.push(resolve("cli"), resolve("tests"), resolve("tools"));
    }
    const probes = join(base, "test/owners/modules.mjs");
    function consume(path) {
        const text = readFileSync(path, "utf8");
        if (!text.includes("import") && !text.includes("export")) {
            return;
        }
        const unit = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
        imports(
            unit.statements,
            request => {
                if (request.startsWith("@") && component.name === "shared") {
                    return request.slice(1) + ".ts";
                }
                if (request.startsWith(".")) {
                    return relative(dir, modulePath(path, request));
                }
            },
            mark,
        );
        // The shared test harness generates named imports from its module inventory.
        if (path === probes) {
            function visit(node) {
                if (
                    ts.isPropertyAssignment(node) &&
                    ts.isStringLiteral(node.name) &&
                    ts.isStringLiteral(node.initializer)
                ) {
                    for (const name of node.initializer.text.split(/\s+/)) {
                        mark(node.name.text, name);
                    }
                }
                ts.forEachChild(node, visit);
            }
            visit(unit);
        }
    }
    for (const folder of folders) {
        visitFiles(folder, consume);
    }
}

function candidates(source, unit, used) {
    const exports = new Map(),
        entries = records(unit);
    const mod = source.checker.getSymbolAtLocation(unit);
    for (const symbol of mod ? source.checker.getExportsOfModule(mod) : []) {
        if (used?.has(symbol.name)) {
            continue;
        }
        const local = symbol.flags & ts.SymbolFlags.Alias ? source.checker.getAliasedSymbol(symbol) : symbol;
        const declaration = local.declarations?.[0];
        if (declaration?.getSourceFile() === unit && declaration.name) {
            const entry = enclosing(entries, declaration.getStart());
            if (entry) {
                exports.set(declaration.name.text, { local, entry, internal: false });
            }
        }
    }
    function visit(node) {
        const found = ts.isIdentifier(node) && exports.get(node.text);
        if (
            found &&
            !found.local.declarations.some(d => d.name === node) &&
            !ts.isExportSpecifier(node.parent) &&
            target(source.checker, node) === found.local
        ) {
            const entry = enclosing(entries, node.getStart());
            if (
                entry?.required &&
                entry !== found.entry &&
                entry.owner !== found.entry &&
                !(fn(entry.node) && entry.node.body && node.pos >= entry.node.body.pos)
            ) {
                exports.delete(node.text);
            } else {
                found.internal = true;
            }
        }
        if (exports.size) {
            ts.forEachChild(node, visit);
        }
    }
    visit(unit);
    return [...exports.values()].map(({ entry, internal }) => ({
        ...problem("export", entry, internal ? "export used only inside this file" : "export has no observed use"),
        hint: true,
    }));
}

export function exportHints(component) {
    const { source } = component;
    const uses = new Map();
    function mark(file, name) {
        if (source.parsed.has(file)) {
            if (!uses.has(file)) {
                uses.set(file, new Set());
            }
            uses.get(file).add(name);
        }
    }
    for (const [file, unit] of source.parsed) {
        imports(children(unit), request => modulePath(file, request), mark);
    }
    if (component.location) {
        clients(component, mark);
    }
    const hints = [];
    for (const [file, unit] of source.parsed) {
        // The package entry and compiler platform providers are consumed by the build.
        const path = component.grouped && file.startsWith("src/") ? file.slice(4) : file;
        if (path === "index.ts" || path.startsWith("platform/") || uses.get(file)?.has("*")) {
            continue;
        }
        hints.push(...candidates(source, unit, uses.get(file)));
    }
    return hints;
}
