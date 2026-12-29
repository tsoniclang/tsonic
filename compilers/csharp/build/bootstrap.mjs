// A command build supplies its own host implementations by checked module
// identity. No output file is inferred from a Tsonic declaration's path.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { compilerImports, dependency, root } from "./command-package.mjs";

const js = dependency("javascript", "compilers/js");
const load = path => import(pathToFileURL(join(js, path)));
const { collect, accepted, prepared, providers, emitted, position, write } = await load("build/project.mjs");
const { installedSources, described, startText } = await load("build/first-command.mjs");
const { libraryLinks, planned } = await load("command/reader.mjs");

function supply(api, options, [kind, ...args]) {
    if (kind === "refuse") {
        throw Error(args[0]);
    }
    if (kind === "fixed") {
        const [id, value] = args;
        if (value === null) {
            api.linkNothing(options, id);
        } else if (typeof value === "number") {
            api.linkNumber(options, id, value);
        } else if (typeof value === "string") {
            api.linkText(options, id, value);
        } else {
            api.linkTruth(options, id, value);
        }
        return;
    }
    const operation = {
        function: "linkFunction",
        static: "linkStatic",
        value: "linkValue",
        object: "linkObject",
        field: "linkField",
    };
    api[operation[kind]](options, ...args);
}

function link(api, request, options, context) {
    const { output, modules, uses, hosts } = context;
    const sites = providers(api, request);
    const rows = sites.map(site => ({ ...site, module: site.source }));
    for (const row of libraryLinks(output, uses, rows, modules)) {
        supply(api, options, row);
    }
    for (const site of sites) {
        if (site.runtime != null || site.instance !== "project") {
            continue;
        }
        const file = hosts.get(site.source);
        if (file === undefined) {
            throw Error("No compiler host for " + site.id);
        }
        api.linkFunction(options, site.id, "native", planned(output, file), "named", site.name);
    }
}

export async function bootstrap(action, sources, links, selected, output) {
    const api = await load("dist/index.js");
    const hosts = new Map([...links].map(path => ["src/" + path, join(js, "dist/compiler/platform.mjs")]));
    for (const stem of ["bytes", "tool", "packages/assets"]) {
        hosts.set("src/backend/libraries/" + stem + ".ts", join(root, "reader", stem + ".mjs"));
    }
    const packages = new Map([
        ["@tsonic/node-js", dependency("node-js", "libs/modules/node/js")],
        ["@tsonic/common", dependency("common", "libs/common")],
        ["@tsonic/platform-js", dependency("platform-js", "libs/platform/js")],
    ]);
    const { source, library, requests } = installedSources(packages, (instance, module) => {
        if (instance !== "project" || !module.startsWith("src/")) {
            return null;
        }
        const path = module.slice(4);
        const text = sources.get(path);
        if (text === undefined) {
            return null;
        }
        return { instance, module, bytes: Buffer.from(text), autoImport: compilerImports, named: null };
    });
    const context = { output, hosts, modules: [], uses: [] };
    const roots = Object.keys(selected).map(path => source("project", path));
    const project = await collect(api, false, roots, {
        source,
        library,
        slots: api.javaScriptSlots(),
        others(project, rows) {
            context.uses = requests(rows);
            context.modules = described(api, project, context.uses);
        },
    });
    const program = accepted(api, project);
    if (action === "check") {
        return;
    }
    const choices = api.createChoices();
    for (const [path, names] of Object.entries(selected)) {
        for (const name of names) {
            api.selectName(choices, position(api, program, "project", path), name);
        }
    }
    const request = prepared(api, program, choices);
    const options = api.createOptions(false);
    link(api, request, options, context);
    const result = emitted(api, request, options);
    const extra = new Map();
    if (selected["src/backend/command/main.ts"]) {
        extra.set("start.mjs", startText(result.exports, "."));
    }
    await write(output, result, { runtime: join(js, "dist/runtime"), extra });
}
