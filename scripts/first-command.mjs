// The first build of the command and the programming interface. The released compiler cannot compile them, so this compiler
// does it, with the list of files from `command-package`. The command itself builds the same package afterwards.
import { existsSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { join } from "node:path";
import { named, pathTo, planned } from "../command/reader.mjs";
import { linkSteps } from "../command/steps.mjs";
import { support, supported } from "../command/support.mjs";
import { contentOf } from "../libraries/homes.mjs";
import { commandExports, commandSources, platform, root } from "./command-package.mjs";
import { accepted, collect, emitted, prepared, providers, position, write } from "./project.mjs";

const { state } = await import(new URL("statements.mjs", import.meta.resolve("@tsonic/host/build")));

// As in the package that the command builds, so that both have the same modules.
const program = "project", inside = "src/", node = "@tsonic/node-js", common = "@tsonic/common";

// The names of Node, as the reader describes them. What the reader leaves out is not told to the compiler here. The build
// by the command itself checks this too.
export async function described(api, project, rows, installed = join(root, "node_modules", node)) {
    const { describe, find } = await import("../libraries/describe.mjs");
    const uses = rows.map(({ instance, specifier, names }) => {
        const folder = instance === node ? installed : instance === common ? join(root, "node_modules", common) : root;
        const library = find(specifier, folder);
        if (!library.found) throw new Error(library.reason);
        return { library, names };
    });
    const modules = supported(describe(root, uses, api.spelledMembers(project)), support);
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
    for (const [position, { instance, specifier }] of rows.entries()) {
        const home = modules.find(row => row.libraries.includes(uses[position].library));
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
    const source = (instance, module) => {
        if (instance === program) {
            const row = sources.get(module.slice(inside.length));
            return row === undefined ? null : { instance, module, bytes: Buffer.from(row.text), named: row.rules === null ? null : row };
        }
        const folder = instance === common ? join(root, "node_modules", common, "src") : library;
        const bytes = readFileSync(join(folder, module)), rules = join(folder, module.replace(/ts$/, "rules.json"));
        return { instance, module, bytes, named: existsSync(rules) ? { text: bytes.toString(), rules: JSON.parse(readFileSync(rules, "utf8")) } : null };
    };
    let modules = [];
    const project = await collect(api, false, selected.map(([path]) => source(program, inside + path)), {
        source,
        library: (_, specifier) => specifier.startsWith("node:") ? source(node, specifier.slice("node:".length) + ".ts") :
            specifier.startsWith("common:") ? source(common, specifier.slice("common:".length) + ".ts") : null,
        others: async (project, rows) => { modules = await described(api, project, rows, installed); },
    });
    const checked = accepted(api, project), choices = api.createChoices(), options = api.createOptions(false);
    for (const [path, names] of selected) for (const name of names) api.selectName(choices, position(api, checked, program, inside + path), name);
    const request = prepared(api, checked, choices), sites = providers(api, request);
    const ownPath = native => native === platform ? planned(place, native) : pathTo(place, native);
    const used = [...new Set(sites.filter(row => row.instance === node).map(row => row.source))], names = named(place, used.map(nativeOf));
    for (const site of sites) {
        if (site.instance === program) linkNative(api, options, site, ownPath(sources.get(site.source.slice(inside.length)).native));
        else if (site.instance === node) linkNative(api, options, site, names[used.indexOf(site.source)]);
    }
    for (const row of linkSteps(sites.map(row => ({ ...row, module: row.source })), modules, { loads: ({ module }) => isBuiltin(module), contentOf })) step(api, options, row);
    const made = emitted(api, request, options);
    await write(directory, made);
    return made.exports;
}
