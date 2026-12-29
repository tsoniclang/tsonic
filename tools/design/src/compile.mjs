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

// Self-build providers consume named exports of common:text. Resolve the actual barrel
// to their defining modules, so unrelated native providers are outside the compiler graph.
function commonText(units, add) {
    const names = new Set();
    for (const unit of units.values()) {
        for (const n of unit.statements) {
            if (ts.isImportDeclaration(n) && n.moduleSpecifier.text === "common:text") {
                const bindings = n.importClause?.namedBindings;
                if (!bindings || !ts.isNamedImports(bindings)) {
                    throw Error(unit.fileName + " needs a named import from common:text");
                }
                for (const member of bindings.elements) {
                    names.add((member.propertyName ?? member.name).text);
                }
            }
        }
    }
    const read = file => readFileSync(resolve(root, "libs/common/src", file), "utf8");
    const barrel = read("text.ts");
    const files = new Map([["text.ts", barrel]]);
    for (const request of imports(barrel)) {
        const path = modulePath("text.ts", request);
        if (path) {
            files.set(path, read(path));
        }
    }
    const { checker, parsed } = tree(files);
    const exports = checker.getExportsOfModule(checker.getSymbolAtLocation(parsed.get("text.ts")));
    const lines = [],
        pending = new Set();
    for (const name of names) {
        const symbol = exports.find(e => e.name === name);
        const def = symbol?.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
        const file = def?.declarations?.[0]?.getSourceFile().fileName;
        if (!file) {
            throw Error("common:text has no export " + name);
        }
        lines.push(
            "export { " +
                def.name +
                (name === def.name ? "" : " as " + name) +
                ' } from "./' +
                file.slice(0, -3) +
                '";',
        );
        pending.add(file);
    }
    add("common", "exports.ts", lines.join("\n"));
    for (const file of pending) {
        const text = files.get(file) ?? read(file);
        add("common", file, text);
        for (const request of imports(text)) {
            const path = modulePath(file, request);
            if (path) {
                pending.add(path);
            }
        }
    }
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
    let common = false;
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
            if (request === "common:text") {
                common = true;
                maps.push([name, request, ["common", "exports.ts"]]);
            }
            if (request.startsWith("@")) {
                maps.push([name, request, componentModule(request, command)]);
            }
        }
    }
    if (common) {
        commonText(
            components.flatMap(c => [...c.design.parsed.values()]),
            add,
        );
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
