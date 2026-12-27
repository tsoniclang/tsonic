import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join } from "node:path";
import ts from "typescript";
import { executable, lookedUp, packageOf, typeOf } from "./package.mjs";

export const settings = {
    target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"], module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true, exactOptionalPropertyTypes: true, noEmit: true, skipLibCheck: true, types: [],
};

const missing = reason => ({ found: false, reason });

function resolve(name, folder) {
    const from = join(folder, "tsonic.mts");
    return ts.resolveModuleName(name, from, settings, ts.sys, undefined, undefined, ts.ModuleKind.ESNext).resolvedModule;
}

// The format of the file that Node loads for a name: "module", "commonjs", or null if there is no such file. It is not run.
function formatOf(file) {
    if (file === null || !/\.[cm]?js$/.test(file)) return null;
    if (/\.[cm]js$/.test(file)) return file.endsWith(".mjs") ? "module" : "commonjs";
    const type = typeOf(file);
    if (type !== undefined) return type === "module" ? "module" : "commonjs";
    return ts.isExternalModule(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest)) ? "module" : "commonjs";
}

// Keep the lookup local to this link pass. A shared declaration is
// insufficient when callers saw different installations of the same name.
export function loadsFrom(folder) {
    const answers = new Map();
    return ({ module, types, files }) => {
        if (isBuiltin(module)) return true;
        if (!answers.has(module)) {
            const declared = resolve(module, folder)?.resolvedFileName;
            answers.set(module, { types: declared && realpathSync(declared), file: executable(lookedUp([module], folder)[0]) });
        }
        const found = answers.get(module);
        return found.types === types && found.file !== null && files.size === 1 && files.has(found.file);
    };
}

// The executable and its format have one source, including package subpaths.
function library(name, native, types, from) {
    const builtin = isBuiltin(native);
    const runtime = builtin ? native : executable(lookedUp([native], from)[0]);
    const format = builtin ? "module" : formatOf(runtime);
    const file = realpathSync(types), owner = packageOf(file);
    if (owner === null) return missing("The types in " + file + " belong to no package.");
    return { found: true, name, native, types: file, from, runtime, format, folder: owner.folder, package: owner.name, version: owner.version };
}

// Finds the package that `import … from name` means in a module of `folder`. Nothing of the package is run.
export function find(name, folder) {
    // A name with `node:` belongs to the library that declares it.
    if (!name.startsWith("node:") && isBuiltin(name)) {
        const types = resolve("@types/node/package.json", folder)?.resolvedFileName
            ?? [folder, ...parents(folder)].map(at => join(at, "node_modules/@types/node/package.json")).find(existsSync);
        if (types === undefined) return missing("The types of Node are not installed. They are in the package @types/node.");
        return library(name, "node:" + name, join(dirname(types), "index.d.ts"), folder);
    }
    const found = resolve(name, folder);
    if (found === undefined) {
        // The name that a package has to have for this one: `js:` for `js:globals`, `@a/b:` for `@a/b:net`, `@a/b` for `@a/b/c`.
        const own = /^.*?:/.exec(name)?.[0] ?? name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/");
        const installed = [folder, ...parents(folder)].some(at => existsSync(join(at, "node_modules", own)));
        return missing(installed ? `The package ${own} is installed, but it has no code or types for the name ${name}.`
            : `No installed package provides the name ${name}. A package does with the name ${own} in its package.json, or in its tsonic.json if it is written in Tsonic.`);
    }
    if (!/\.d\.[cm]?ts$/.test(found.resolvedFileName)) {
        return missing("The package " + name + " has no types.");
    }
    return library(name, name, found.resolvedFileName, folder);
}

function* parents(folder) {
    for (let at = dirname(folder); at !== folder; folder = at, at = dirname(at)) yield at;
}
