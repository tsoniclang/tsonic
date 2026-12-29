import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { api, inspect, platform, syntax } from "./compiler.mjs";
import ts from "typescript";
import { componentModule, modulePath, platformSibling, suppliedFormat, tree } from "./tree.mjs";
import { describe, enclosing, issue } from "./contract.mjs";

const root = process.cwd();

// Resolve names at the common library's public modules. A skeleton uses only
// selected exports. Following the declaring modules keeps unused providers out.
function commonSources(directory) {
    const files = new Map(),
        dependencies = new Map();
    const pending = new Set(["prelude.ts", "text.ts"]);
    for (const file of pending) {
        const text = readFileSync(resolve(directory, file), "utf8");
        files.set(file, text);
        const paths = syntax({ fileName: file, text })
            .paths.map(({ request }) => modulePath(file, request))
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
    const directory = resolve(components[0]?.repository ?? root, "libs/common/src");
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
        maps = [],
        ambients = [],
        keys = new Set();
    function add(instance, path, text) {
        const key = instance + "/" + path;
        if (keys.has(key)) {
            throw Error("Duplicate design module " + key);
        }
        keys.add(key);
        modules.push({ instance, module: path, logical: key, bytes: Buffer.from(text) });
    }
    const ambient = instance => {
        for (const specifier of ["lang:defaults", "lang:classes", "lang:capabilities"]) {
            ambients.push({ instance, specifier, path: "tsonic.json", start: 0, end: 1 });
        }
    };
    const command = components.some(c => c.name === "command");
    const platformFiles = components.find(c => c.name === "shared")?.design.parsed;
    for (const component of components) {
        const { name, design } = component;
        const format = suppliedFormat(component, design.parsed);
        let needsFormat = false;
        const requests = new Set();
        const siblings = new Map();
        for (const [file, unit] of design.parsed) {
            add(name, file, unit.text);
            for (const { request } of syntax(unit).paths) {
                requests.add(request);
                if (format && modulePath(file, request) === format) {
                    needsFormat = true;
                }
                const sibling = platformSibling(name, file, request, path => design.parsed.has(path));
                if (sibling && platformFiles?.has(sibling)) {
                    siblings.set(modulePath(file, request), sibling);
                }
            }
        }
        for (const [path, sibling] of siblings) {
            const request = "@" + sibling.slice(0, -3);
            add(name, path, 'export * from "' + request + '";');
            requests.add(request);
        }
        ambient(name);
        if (name === "shared") {
            for (const m of environment.platform) {
                add(name, m.source, m.text);
            }
            if (design.parsed.has("platform/self/ieee.ts") || design.parsed.has("platform/self/wide.ts")) {
                add(name, "platform/self/bits.ts", 'export { NumericBits } from "../bits.js";');
            }
        } else if (needsFormat) {
            add(name, format, environment.format.text);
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
    return { modules, maps, ambients };
}

export async function compile(components) {
    const project = inputs(components, await platform());
    const missing = [];
    const known = new Set(project.modules.map(m => m.instance + "/" + m.module));
    for (const [name, request, [owner, path]] of project.maps) {
        if (request.startsWith("@") && !known.has(owner + "/" + path)) {
            const design = components.find(c => c.name === name).design;
            for (const [file, unit] of design.parsed) {
                for (const site of syntax(unit).paths) {
                    if (site.request === request) {
                        missing.push({
                            ...issue(1, file, site.spelling, "missing " + owner + " module " + path, site.line),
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
    const view = inspect(project);
    const outcome = api.outcome(view);
    if (outcome.kind === "Checked") {
        return [];
    }
    const findings = api.findings(view);
    if (outcome.kind !== "Rejected" || !findings.length) {
        return [
            issue(
                1,
                "<project>",
                "<compiler>",
                JSON.stringify(outcome, (_, v) => (typeof v === "bigint" ? String(v) : v)),
            ),
        ];
    }
    return findings.map(row => {
        const { instance: name, module: file, start: pos } = row.site;
        const unit = components.find(c => c.name === name)?.design.parsed.get(file);
        const entry = unit && enclosing(describe(unit, false).entries, pos);
        const label = entry?.label ?? "<module>";
        const message = [row.code, row.message, row.reason, unit?.text.slice(pos, pos + 50).split("\n")[0]]
            .filter(Boolean)
            .join(" ");
        return { ...issue(1, file, label, message, (row.site.line ?? 0) + 1), component: name };
    });
}
