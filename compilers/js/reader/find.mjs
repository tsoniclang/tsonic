import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, relative, isAbsolute, sep } from "node:path";
import ts from "typescript";
import { executable, lookedUp, packageOf, typeOf } from "./package.mjs";

export const settings = {
    target: ts.ScriptTarget.ESNext,
    lib: ["lib.esnext.d.ts"],
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    exactOptionalPropertyTypes: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
};

const missing = reason => ({ found: false, reason });

function resolve(name, folder) {
    const from = join(folder, "tsonic.mts");
    return ts.resolveModuleName(name, from, settings, ts.sys, undefined, undefined, ts.ModuleKind.ESNext)
        .resolvedModule;
}

// The format of the file that Node loads for a name: "module", "commonjs", or null if there is no such file. It is not run.
function formatOf(file, inputs) {
    if (file === null || !/\.[cm]?js$/.test(file)) {
        return null;
    }
    if (/\.[cm]js$/.test(file)) {
        return file.endsWith(".mjs") ? "module" : "commonjs";
    }
    const type = typeOf(file, inputs);
    if (type !== undefined) {
        return type === "module" ? "module" : "commonjs";
    }
    return ts.isExternalModule(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest))
        ? "module"
        : "commonjs";
}

// One isolated query for the distinct runtime imports in one folder.
function executables(folder, imports) {
    const names = [...new Set(imports)].filter(name => !isBuiltin(name));
    if (names.length === 0) {
        return new Map();
    }
    const urls = lookedUp(names, folder);
    return new Map(names.map((name, i) => [name, executable(urls[i])]));
}

// The output gets a fresh answer, even if it sits beside a requester.
export function loadsFrom(folder, imports) {
    const paths = executables(folder, imports),
        declarations = new Map();
    return ({ module, types, files }) => {
        if (isBuiltin(module)) {
            return true;
        }
        if (!declarations.has(module)) {
            const found = resolve(module, folder)?.resolvedFileName;
            declarations.set(module, found && realpathSync(found));
        }
        const path = paths.get(module);
        return declarations.get(module) === types && path != null && files.size === 1 && files.has(path);
    };
}

// The collector has selected a single real file. Its specifier is relative to
// the source root, which need not be the package or the output directory.
function sourceFile({ specifier: name, source, folder: from }, inputs) {
    const declaration = source.slice(0, -3) + ".d.ts";
    if (!source.endsWith(".js")) {
        return missing("Expected a JavaScript file at " + source + ".");
    }
    try {
        const typed = statSync(declaration, { throwIfNoEntry: false }) !== undefined;
        for (const path of typed ? [source, declaration] : [source]) {
            if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
                return missing("Missing file " + path + ".");
            }
            inputs?.add(path);
            const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest);
            const issue = file.parseDiagnostics[0];
            if (issue) {
                return missing(path + ": " + ts.flattenDiagnosticMessageText(issue.messageText, " "));
            }
        }
        const runtime = realpathSync(source);
        return {
            found: true,
            name,
            native: name,
            source,
            from,
            types: typed ? realpathSync(declaration) : null,
            runtime,
            format: formatOf(runtime, inputs),
        };
    } catch (error) {
        return missing("Cannot read " + name + ". " + error.message);
    }
}

export function findAll(uses, inputs) {
    const rows = uses.map(row => (row.source == null ? declared(row.specifier, row.folder) : sourceFile(row, inputs)));
    for (const [folder, group] of Map.groupBy(
        rows.filter(row => row.found && !row.source),
        row => row.from,
    )) {
        const paths = executables(
            folder,
            group.map(row => row.native),
        );
        for (const row of group) {
            const builtin = isBuiltin(row.native);
            row.runtime = builtin ? row.native : paths.get(row.native);
            if (!builtin && row.runtime) {
                inputs?.add(row.runtime);
            }
            row.format = builtin ? "module" : formatOf(row.runtime, inputs);
        }
    }
    return rows;
}

export function find(specifier, folder) {
    return findAll([{ specifier, folder }])[0];
}

function library(name, native, types, from) {
    const file = realpathSync(types),
        owner = packageOf(file);
    if (owner === null) {
        return missing("The types in " + file + " belong to no package.");
    }
    return {
        found: true,
        name,
        native,
        types: file,
        from,
        folder: owner.folder,
        package: owner.name,
        version: owner.version,
    };
}

// Only the importing package supplies declarations for a short Node name.
export function nodeDeclaration(name, folder) {
    const root = [folder, ...parents(folder)].find(at => existsSync(join(at, "package.json")));
    if (root === undefined) {
        return;
    }
    const path = join(root, "node-types", name + ".d.ts");
    if (!existsSync(path)) {
        return;
    }
    const file = realpathSync(path),
        local = relative(realpathSync(root), file);
    if (!isAbsolute(local) && local.startsWith("node-types" + sep)) {
        return file;
    }
}

// Finds the package that `import … from name` means in a module of `folder`. Nothing of the package is run.
function declared(name, folder) {
    // A name with `node:` belongs to the library that declares it.
    if (!name.startsWith("node:") && isBuiltin(name)) {
        const types = nodeDeclaration(name, folder);
        if (types === undefined) {
            return missing(
                `Missing declarations for Node module ${name}. Supply node-types/${name}.d.ts in the importing package.`,
            );
        }
        return library(name, "node:" + name, types, folder);
    }
    const found = resolve(name, folder);
    if (found === undefined) {
        // The name that a package has to have for this one: `sample:` for `sample:clock`, `@a/b:` for `@a/b:net`, `@a/b` for `@a/b/c`.
        const own =
            /^.*?:/.exec(name)?.[0] ??
            name
                .split("/")
                .slice(0, name.startsWith("@") ? 2 : 1)
                .join("/");
        const installed = [folder, ...parents(folder)].some(at => existsSync(join(at, "node_modules", own)));
        return missing(
            installed
                ? `The package ${own} is installed, but it has no code or types for the name ${name}.`
                : `No installed package provides the name ${name}. A package does with the name ${own} in its package.json, or in its tsonic.json if it is written in Tsonic.`,
        );
    }
    if (!/\.d\.[cm]?ts$/.test(found.resolvedFileName)) {
        return missing("The package " + name + " has no types.");
    }
    return library(name, name, found.resolvedFileName, folder);
}

function* parents(folder) {
    for (let at = dirname(folder); at !== folder; folder = at, at = dirname(at)) {
        yield at;
    }
}
