import { dirname, join } from "node:path";
import ts from "typescript";
import { isBuiltin } from "node:module";
import { nodeDeclaration, settings } from "./find.mjs";
import { isName } from "./inputs.mjs";

const S = ts.SymbolFlags;
// Types that the reader compares with.
const probes = { bytes: "Uint8Array<ArrayBuffer>", anyBytes: "Uint8Array", promise: "Promise<void>", thenable: "PromiseLike<void>", error: "Error",
    callable: "Function", text: "string", number: "number", truth: "boolean", list: "string[]", function: "() => void",
    anyText: "string", anyList: "any[]", anyFunction: "(...inputs: any[]) => any", arrayLike: "ArrayLike<string>", iterable: "Iterable<string>" };

// One TypeScript program for all libraries, with one source for each folder that asks.
export function open(libraries, inputs) {
    const folders = Map.groupBy(libraries, row => row.from), sources = new Map();
    for (const [folder, rows] of folders) {
        sources.set(join(folder, "tsonic.mts"), rows.map(row => `import ${JSON.stringify(row.source ? row.types : row.native)};\n`).join("")
            + Object.entries(probes).map(([name, type]) => `declare const probe_${name}: ${type};\n`).join(""));
    }
    const declarations = new Set(libraries.filter(row => row.source).map(row => row.types));
    const options = settings;
    const host = ts.createCompilerHost(options), read = host.getSourceFile, exists = host.fileExists, text = host.readFile;
    // The options for the file have its format, and with it the types for `import` count.
    host.getSourceFile = (path, format, ...rest) => sources.has(path) ? ts.createSourceFile(path, sources.get(path), format, true) : read(path, format, ...rest);
    host.fileExists = path => sources.has(path) || exists(path);
    host.readFile = path => {
        const content = sources.get(path) ?? text(path);
        if (content !== undefined && !sources.has(path)) inputs?.add(path);
        return content;
    };
    // TypeScript would take two copies of the same version for one. They are two libraries.
    host.resolveModuleNameLiterals = (names, from, redirected, all, file) => names.map(name => {
        if (sources.has(from) && declarations.has(name.text)) {
            return { resolvedModule: { resolvedFileName: name.text, extension: ts.Extension.Dts } };
        }
        if (isBuiltin(name.text)) {
            const path = nodeDeclaration(name.text.replace(/^node:/, ""), dirname(from));
            if (!path) return { resolvedModule: undefined };
            return { resolvedModule: { resolvedFileName: path, extension: ts.Extension.Dts, isExternalLibraryImport: true } };
        }
        const found = ts.resolveModuleName(name.text, from, all, host, undefined, redirected, ts.getModeForUsageLocation(file, name, all));
        return found.resolvedModule === undefined ? found : { ...found, resolvedModule: { ...found.resolvedModule, packageId: undefined } };
    });
    const program = ts.createProgram([...sources.keys()], options, host), checker = program.getTypeChecker(), modules = new Map();
    if (inputs) for (const file of program.getSourceFiles()) {
        if (!sources.has(file.fileName) && !program.isSourceFileDefaultLibrary(file)) inputs.add(file.fileName);
    }
    for (const [folder, rows] of folders) {
        const { statements } = program.getSourceFile(join(folder, "tsonic.mts"));
        for (const [index, row] of rows.entries()) modules.set(row, checker.getSymbolAtLocation(statements[index].moduleSpecifier));
    }
    const first = program.getSourceFile(sources.keys().next().value).statements.filter(ts.isVariableStatement);
    const types = Object.fromEntries(first.map(row => row.declarationList.declarations[0]).map(row => [row.name.text.slice(6), checker.getTypeAtLocation(row)]));
    const lost = "a type that was not found";
    return { program, checker, libraries, lost, probes: types, exportsOf: row => exportsOf(checker, row, modules.get(row)) };
}

export const plainSymbol = (checker, symbol) => symbol.flags & S.Alias ? checker.getAliasedSymbol(symbol) : symbol;

// The name in the declaration of a symbol. TypeScript calls every default export `default`. Null if there is no name.
export function nameOf(symbol) {
    if (symbol.name !== "default") return symbol.name;
    const name = symbol.declarations?.map(ts.getNameOfDeclaration).find(item => item !== undefined && ts.isIdentifier(item));
    return name?.text ?? null;
}

// The last part of the name in an import, as a name of Tsonic.
function placeName(specifier) {
    const text = specifier.split(/[/:]/).at(-1).replaceAll(/[^\w$]/g, "_");
    return /^\d/.test(text) ? "_" + text : text;
}

// What a module exports without a name gets the name of its declaration, or that of its place. A name like `_default`
// is what the compiler of TypeScript writes for an expression, or a name that nobody should see.
function giveNames(found, unnamed, place) {
    for (const [symbol, access] of unnamed) {
        const own = nameOf(symbol);
        const names = [own?.startsWith("_") ? null : own, place].filter(name => name !== null && isName(name));
        // A type and a value can have the same name.
        const joins = item => (item.symbol.flags & (S.Value | S.Alias)) === 0 && (symbol.flags & (S.Type | S.Alias)) === 0;
        const name = names.find(item => !found.has(item) || found.get(item).symbol === symbol || joins(found.get(item)));
        if (name === undefined) continue;
        if (!found.has(name)) found.set(name, { symbol, access });
        else if (found.get(name).symbol !== symbol) found.set(name, { ...found.get(name), value: { symbol, access } });
        if (!found.has(place)) found.set(place, { elsewhere: name });
    }
}

// The exports of a library: for each name its symbol and how the output reaches it, or the name that it has instead. Null if
// the file does not describe a module.
function exportsOf(checker, row, symbol) {
    if (symbol === undefined) return null;
    const builtin = row.native.startsWith("node:"), found = new Map(), unnamed = [], common = row.format === "commonjs";
    const whole = { how: "named", name: "default" }, typed = symbol.declarations.some(item => item.getSourceFile().impliedNodeFormat === ts.ModuleKind.CommonJS);
    for (const item of checker.getExportsOfModule(symbol)) {
        const target = plainSymbol(checker, item), value = (target.flags & S.Variable) !== 0;
        if (item.name === "default") unnamed.push([target, common && typed ? { how: "member", name: "default" } : whole]);
        else if (item.name !== "export=") found.set(item.name, { symbol: target, access: { how: common || (builtin && value) ? "member" : "named", name: item.name } });
    }
    // `export = value`: the module is one object, and its members are the exports.
    const single = symbol.exports?.get("export=");
    if (single !== undefined) {
        const target = plainSymbol(checker, single);
        if (target.flags & S.Variable) {
            for (const item of checker.getPropertiesOfType(checker.getTypeOfSymbol(target))) {
                if (!found.has(item.name)) found.set(item.name, { symbol: item, access: { how: "member", name: item.name } });
            }
        }
        unnamed.push([target, whole]);
    }
    giveNames(found, unnamed, placeName(row.name));
    return found;
}
