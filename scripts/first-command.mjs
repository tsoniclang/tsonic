// The first build of the command and the programming interface. The released compiler cannot compile them, so this compiler
// does it, with the list of files from `command-package`. The command itself builds the same package afterwards.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { libraryLinks, named, pathTo, planned, readLibraries } from "../command/reader.mjs";
import { commandExports, commandSources, platform, root } from "./command-package.mjs";
import { accepted, collect, emitted, prepared, providers, position, write } from "./project.mjs";

const { state } = await import(new URL("statements.mjs", import.meta.resolve("@tsonic/host/build")));

// As in the package that the command builds, so that both have the same modules.
const program = "project", inside = "src/", node = "@tsonic/node-js", common = "@tsonic/common";

// The same installed package source is used for the first build and the reference clients.
export function installedSources(packages, projectSource = () => null) {
    const files = new Map(), prefixes = new Map();
    function dependency(name, from) {
        const installed = createRequire(join(from, "package.json")).resolve(name + "/tsonic.json");
        packages.set(name, dirname(installed));
    }
    function prefixOf(name, folder) {
        if (!prefixes.has(name)) prefixes.set(name, JSON.parse(readFileSync(join(folder, "tsonic.json"), "utf8")).name);
        return prefixes.get(name);
    }
    function source(instance, module) {
        if (!packages.has(instance)) return projectSource(instance, module);
        const path = join(packages.get(instance), "src", module);
        if (files.has(path)) return files.get(path);
        const variant = path.replace(/\.ts$/, ".js.ts");
        const selected = existsSync(variant) ? variant : path;
        if (!existsSync(selected)) return null;
        const bytes = readFileSync(selected), rules = selected.replace(/\.ts$/, ".rules.json");
        const named = existsSync(rules) ? { text: bytes.toString(), rules: JSON.parse(readFileSync(rules, "utf8")) } : null;
        files.set(path, { instance, module, bytes, named });
        return files.get(path);
    }
    function selected(instance, specifier) {
        const folder = packages.get(instance);
        if (!folder || !specifier.startsWith("./") || !specifier.endsWith(".js")) return undefined;
        const base = realpathSync(join(folder, "src")), file = realpathSync(join(base, specifier));
        const path = relative(base, file);
        if (isAbsolute(path) || path === ".." || path.startsWith(".." + sep)) throw new Error("Outside source folder " + specifier);
        return file;
    }
    function library(instance, specifier) {
        if (specifier.startsWith("./") && specifier.endsWith(".js")) {
            const alias = source(instance, specifier.slice(2, -3) + ".ts");
            const folder = packages.get(instance);
            if (!folder || !existsSync(join(folder, "src", specifier))) return alias;
            if (alias) throw new Error("Ambiguous JavaScript source " + specifier);
            return null;
        }
        if (specifier.startsWith("common:") && !packages.has(common)) dependency(common, root);
        if (specifier.startsWith("platform:") && !packages.has("@tsonic/platform-js")) {
            dependency("@tsonic/platform-js", packages.get(common) ?? root);
        }
        for (const [name, folder] of packages) {
            const prefix = prefixOf(name, folder);
            if (specifier === prefix) return source(name, "index.ts");
            if (prefix.endsWith(":") && specifier.startsWith(prefix)) return source(name, specifier.slice(prefix.length) + ".ts");
        }
        return null;
    }
    const requests = rows => rows.map(({ instance, specifier, names }) => ({
        instance, specifier, names, folder: packages.get(instance) ?? root,
        source: selected(instance, specifier),
    }));
    return { source, library, requests };
}

export function described(api, project, requests) {
    const { modules, found } = readLibraries(root, requests, api.spelledMembers(project), new Set());
    for (const library of found) if (!library.found) throw new Error(library.reason);
    for (const row of modules) {
        api.describeModule(project, row.instance, row.module, row.native, row.content);
        for (const item of row.items) {
            api[item.members === undefined ? "declareItem" : "declareType"](project, item.id, item.name, item.native, item.text);
            for (const member of item.members ?? []) api.declareMember(project, member.id, member.native, member.text);
        }
        for (const { name, id } of row.refers) api.referTo(project, name, id);
        for (const { name, id } of row.passes) api.passOn(project, name, id);
        state(api, project, row.facts);
    }
    for (const [position, { instance, specifier }] of requests.entries()) {
        const home = modules.find(row => row.libraries.includes(found[position]));
        api.mapModule(project, instance, specifier, home.instance, home.module);
    }
    return modules;
}

const calls = { function: "linkFunction", static: "linkStatic", value: "linkValue", object: "linkObject", field: "linkField" };
const fixed = { string: "linkText", number: "linkNumber", boolean: "linkTruth" };

function step(api, options, [name, ...values]) {
    if (name === "refuse") throw new Error(values[0]);
    if (name !== "fixed") api[calls[name]](options, ...values);
    else if (values[1] === null) api.linkNothing(options, values[0]);
    else api[fixed[typeof values[1]]](options, ...values);
}

// A function of a native file, or a member of its class.
function linkNative(api, options, { id, name, method, plain }, from) {
    const [owner, member] = id.slice(id.indexOf("#") + 1).split("(")[0].split(".");
    if (method && !plain) return api.linkFunction(options, id, "native", "", "object", member);
    const made = member === "constructor";
    api.linkFunction(options, id, made ? "native new" : "native", from, "named", member === undefined ? name : owner);
    if (member !== undefined && !made) api.linkStatic(options, member);
}

// The text of a file that starts the command, as this compiler writes it for a program. `folder` is the way to the output.
export const startText = (entries, folder) => `#!/usr/bin/env node
import { setSourceMapsSupport } from "node:module";
setSourceMapsSupport(true, { nodeModules: true });
const { main } = await import("${folder}/${entries.find(row => row.name === "main").module}");
main();
`;

// Writes the program into the new folder `directory` and gives its exports. `place` is where this folder will be, `further` has
// files that are not in `command`, and `installed` is the folder of `@tsonic/node-js`.
export async function firstCommand(api, directory, place, { exports, further = [], installed = join(root, "node_modules", node) } = {}) {
    const library = join(installed, "src"), nativeOf = module => join(library, module.replace(/ts$/, "mjs"));
    const sources = await commandSources(further), selected = Object.entries(exports ?? await commandExports());
    const packages = new Map([[node, installed]]);
    const { source, library: imported, requests } = installedSources(packages, (instance, module) => {
        const row = sources.get(module.slice(inside.length));
        return row === undefined ? null : { instance, module, bytes: Buffer.from(row.text), named: row.rules === null ? null : row };
    });
    let modules = [], uses = [];
    const project = await collect(api, false, selected.map(([path]) => source(program, inside + path)), {
        source, library: imported,
        others: (project, rows) => { uses = requests(rows); modules = described(api, project, uses); },
    });
    const checked = accepted(api, project), choices = api.createChoices(), options = api.createOptions(false);
    for (const [path, names] of selected) for (const name of names) api.selectName(choices, position(api, checked, program, inside + path), name);
    const request = prepared(api, checked, choices), sites = providers(api, request);
    const ownPath = native => native === platform ? planned(place, native) : pathTo(place, native);
    const supplied = new Set();
    for (const row of libraryLinks(place, uses, sites.map(site => ({ ...site, module: site.source })), modules)) {
        if (row[0] === "function") supplied.add(row[1]);
        step(api, options, row);
    }
    const pending = sites.filter(site => site.runtime == null && !supplied.has(site.id));
    const used = [...new Set(pending.filter(row => row.instance === node).map(row => row.source))], names = named(place, used.map(nativeOf));
    for (const site of pending) {
        if (site.instance === program) linkNative(api, options, site, ownPath(sources.get(site.source.slice(inside.length)).native));
        else if (site.instance === node) linkNative(api, options, site, names[used.indexOf(site.source)]);
    }
    const made = emitted(api, request, options);
    await write(directory, made);
    return made.exports;
}
