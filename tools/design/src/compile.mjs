import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { componentModule, modulePath, tree } from "./tree.mjs";
import { describe, enclosing, issue, lineAt } from "./contract.mjs";

const root = process.cwd();
const host = process.env.TSONIC_DESIGN_HOST ?? resolve(root, "compilers/shared");
const load = path => import(pathToFileURL(resolve(host, path)));
let ready;
async function compiler() {
    if (!existsSync(resolve(host, "dist/index.js"))) {
        throw Error(
            "Missing " +
                resolve(host, "dist/index.js") +
                ". Build the shared compiler first with npm --prefix compilers/shared run build",
        );
    }
    const api = await load("dist/index.js");
    const { build, outcomeOf } = await load("test/cases/current.mjs");
    const { limits } = await load("test/cases/read.mjs");
    const { catalog } = await load("bootstrap/catalog.mjs");
    const { declarations } = await load("bootstrap/declarations.mjs");
    const { inlineDeclarations } = await load("bootstrap/statements.mjs");
    const { formats } = await load("bootstrap/target-sources.mjs");
    const { unpack } = await load("bootstrap/archive.mjs");
    const { loadCompiler } = await load("bootstrap/load.mjs");
    const temp = resolve(import.meta.dirname, "../.temp");
    const platform = await catalog(await loadCompiler(await unpack(temp)), temp);
    return {
        api,
        build,
        outcomeOf,
        limits,
        platform: declarations(platform, false).map(inlineDeclarations),
        format: formats(),
    };
}

const imports = text => ts.preProcessFile(text, true, true).importedFiles.map(f => f.fileName);

// Resolve names at the common library's public modules. A skeleton uses only
// selected exports. Following the declaring modules keeps unused providers out.
function commonSources(directory) {
    const files = new Map(),
        dependencies = new Map();
    const pending = new Set(["prelude.ts", "text.ts"]);
    for (const file of pending) {
        const text = readFileSync(resolve(directory, file), "utf8");
        files.set(file, text);
        const paths = imports(text)
            .map(request => modulePath(file, request))
            .filter(Boolean);
        dependencies.set(file, paths);
        for (const path of paths) {
            pending.add(path);
        }
    }
    const { checker, parsed } = tree(files);
    function symbols(file) {
        const owner = checker.getSymbolAtLocation(parsed.get(file));
        return new Map(checker.getExportsOfModule(owner).map(symbol => [symbol.name, symbol]));
    }
    return { files, dependencies, checker, prelude: symbols("prelude.ts"), text: symbols("text.ts") };
}

function commonNames(design, prelude) {
    const implicit = new Set(),
        explicit = new Set();
    function visit(node) {
        if (ts.isImportDeclaration(node) && node.moduleSpecifier.text === "common:text") {
            const bindings = node.importClause?.namedBindings;
            if (!bindings || !ts.isNamedImports(bindings)) {
                throw Error(node.getSourceFile().fileName + " needs a named import from common:text");
            }
            for (const member of bindings.elements) {
                explicit.add((member.propertyName ?? member.name).text);
            }
            return;
        }
        if (
            ts.isIdentifier(node) &&
            prelude.has(node.text) &&
            !design.checker.getSymbolAtLocation(node)?.declarations?.length
        ) {
            implicit.add(node.text);
        }
        ts.forEachChild(node, visit);
    }
    for (const unit of design.parsed.values()) {
        visit(unit);
    }
    return { implicit, explicit };
}

function commonModules(components, add, maps, ambients) {
    const directory = resolve(root, "libs/common/src");
    // Standalone repositories can check designs without the compiler libraries.
    if (!existsSync(directory)) {
        return;
    }
    const { files, dependencies, checker, prelude, text } = commonSources(directory);
    const pending = new Set();
    function provide(kind, requested, symbols) {
        if (!requested.size) {
            return;
        }
        const specifier = "common:" + kind;
        const lines = [];
        for (const key of requested) {
            const symbol = symbols.get(key);
            const def = symbol?.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
            const file = def?.declarations?.[0]?.getSourceFile().fileName;
            if (!file) {
                throw Error(specifier + " has no export " + key);
            }
            const binding = def.name === key ? key : def.name + " as " + key;
            lines.push("export { " + binding + ' } from "./' + file.slice(0, -3) + '";');
            pending.add(file);
        }
        add("common", "exports-" + kind + ".ts", lines.join("\n"));
    }
    const implicitNames = new Set(),
        explicitNames = new Set();
    for (const { name, design } of components) {
        const { implicit, explicit } = commonNames(design, prelude);
        if (implicit.size) {
            for (const key of implicit) {
                implicitNames.add(key);
            }
            maps.push([name, "common:prelude", ["common", "exports-prelude.ts"]]);
            ambients.push({ instance: name, specifier: "common:prelude", path: "tsonic.json", start: 0, end: 1 });
        }
        if (explicit.size) {
            for (const key of explicit) {
                explicitNames.add(key);
            }
            maps.push([name, "common:text", ["common", "exports-text.ts"]]);
        }
    }
    provide("prelude", implicitNames, prelude);
    provide("text", explicitNames, text);
    for (const file of pending) {
        add("common", file, files.get(file));
        for (const path of dependencies.get(file)) {
            pending.add(path);
        }
    }
    return pending.size;
}

function inputs(components, environment) {
    const modules = [],
        roots = [],
        maps = [],
        ambients = [],
        keys = new Set();
    function add(instance, path, text) {
        const key = instance + "/" + path;
        if (keys.has(key)) {
            throw Error("Duplicate design module " + key);
        }
        keys.add(key);
        modules.push({ instance, module: path, path, logical: key, bytes: Buffer.from(text) });
        roots.push([instance, path]);
    }
    const ambient = instance => {
        for (const specifier of ["lang:defaults", "lang:classes", "lang:capabilities"]) {
            ambients.push({ instance, specifier, path: "tsonic.json", start: 0, end: 1 });
        }
    };
    const command = components.some(c => c.name === "command");
    for (const { name, design } of components) {
        const requests = new Set();
        for (const [file, unit] of design.parsed) {
            add(name, file, unit.text);
            for (const request of imports(unit.text)) {
                requests.add(request);
            }
        }
        ambient(name);
        if (name === "shared") {
            for (const m of environment.platform) {
                add(name, m.source, m.text);
            }
            if (design.parsed.has("platform/self/ieee.ts") || design.parsed.has("platform/self/wide.ts")) {
                add(name, "platform/self/bits.ts", 'export { NumericBits } from "../bits.js";');
            }
        } else if (
            !design.parsed.has("platform/format.ts") &&
            [...requests].some(s => s.endsWith("/platform/format.js"))
        ) {
            add(name, "platform/format.ts", environment.format.text);
        }
        for (const request of requests) {
            if (request.startsWith("@")) {
                maps.push([name, request, componentModule(request, command)]);
            }
        }
    }
    if (commonModules(components, add, maps, ambients)) {
        ambient("common");
    }
    return { modules, roots, maps, ambients, library: true, limits: environment.limits };
}

export async function compile(components) {
    ready ??= compiler();
    const env = await ready;
    const project = inputs(components, env);
    const missing = [];
    const known = new Set(project.modules.map(m => m.instance + "/" + m.module));
    for (const [name, request, [owner, path]] of project.maps) {
        if (request.startsWith("@") && !known.has(owner + "/" + path)) {
            const design = components.find(c => c.name === name).design;
            for (const [file, unit] of design.parsed) {
                for (const n of unit.statements) {
                    if (n.moduleSpecifier?.text === request) {
                        missing.push({
                            ...issue(
                                1,
                                file,
                                n.importClause?.getText() ?? request,
                                "missing " + owner + " module " + path,
                                lineAt(unit, n.getStart()),
                            ),
                            component: name,
                        });
                    }
                }
            }
        }
    }
    if (missing.length) {
        return missing;
    }
    const input = env.build(env.api, project);

    const result = env.api.checkSource(input);
    const outcome = env.outcomeOf(env.api, result);
    if (outcome.accepted) {
        return [];
    }
    if (!outcome.refused?.length) {
        return [
            issue(
                1,
                "<project>",
                "<compiler>",
                JSON.stringify(outcome, (_, v) => (typeof v === "bigint" ? String(v) : v)),
            ),
        ];
    }
    return outcome.refused.map(row => {
        const [name, file] = row.module ?? ["?", "<project>"];
        const unit = components.find(c => c.name === name)?.design.parsed.get(file);
        const pos = unit ? Buffer.from(unit.text).subarray(0, row.start).toString().length : 0;
        const entry = unit && enclosing(describe(unit, false).entries, pos);
        const label = entry?.label ?? "<module>";
        const message = [row.code, row.reason, unit?.text.slice(pos, pos + 50).split("\n")[0]]
            .filter(Boolean)
            .join(" ");
        return { ...issue(1, file, label, message, unit ? lineAt(unit, pos) : 1), component: name };
    });
}
