import { dirname } from "node:path";
import { isBuiltin } from "node:module";
import { realpathSync } from "node:fs";
import ts from "typescript";
import { nodeDeclaration, settings } from "./find.mjs";

// TypeScript owns name binding, including re-exports. Read the written
// declarations themselves, before any type can be reduced or inferred.
export function open(libraries, inputs) {
    const options = { ...settings, lib: undefined, noLib: true };
    const host = ts.createCompilerHost(options);
    const read = host.readFile;
    host.readFile = path => {
        const text = read(path);
        if (text !== undefined) {
            inputs?.add(path);
        }
        return text;
    };
    host.resolveModuleNameLiterals = (names, from, redirected, all, file) =>
        names.map(name => {
            if (isBuiltin(name.text)) {
                const path = nodeDeclaration(name.text.replace(/^node:/, ""), dirname(from));
                return { resolvedModule: path && { resolvedFileName: path, extension: ts.Extension.Dts } };
            }
            const mode = ts.getModeForUsageLocation(file, name, all);
            const found = ts.resolveModuleName(name.text, from, all, host, undefined, redirected, mode);
            const target = found.resolvedModule;
            if (!target || !/\.d\.[cm]?ts$/.test(target.resolvedFileName)) {
                return { resolvedModule: undefined };
            }
            // Distinct installations of a version have distinct type identities.
            return {
                resolvedModule: {
                    ...target,
                    resolvedFileName: realpathSync(target.resolvedFileName),
                    packageId: undefined,
                },
            };
        });
    const program = ts.createProgram(
        libraries.map(row => row.types),
        options,
        host,
    );
    for (const file of program.getSourceFiles()) {
        inputs?.add(file.fileName);
    }
    const checker = program.getTypeChecker();
    function exportsOf(row) {
        const file = program.getSourceFile(row.types),
            symbol = checker.getSymbolAtLocation(file);
        if (!symbol || file.parseDiagnostics.length) {
            return null;
        }
        const found = new Map();
        if (symbol.exports?.has("export=")) {
            return new Map([["export=", null]]);
        }
        for (const item of checker.getExportsOfModule(symbol)) {
            const target = plainSymbol(checker, item);
            const member =
                row.format === "commonjs" || (row.native.startsWith("node:") && target.flags & ts.SymbolFlags.Variable);
            found.set(item.name, { symbol: target, access: { how: member ? "member" : "named", name: item.name } });
        }
        return found;
    }
    return { program, checker, libraries, exportsOf };
}

export function plainSymbol(checker, symbol) {
    return symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}
