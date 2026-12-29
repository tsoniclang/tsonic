// The Rust and JavaScript commands share the first build interface. The
// Rust inventory assigns the files implementing the selected project hosts.
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { commandPackage } from "./command-package.mjs";

const js = fileURLToPath(new URL("../", import.meta.resolve("@tsonic/javascript")));
const load = path => import(pathToFileURL(join(js, path)));
const { collect, accepted, prepared, providers, emitted, position, write } = await load("build/project.mjs");
const { installedSources, described, startText } = await load("build/first-command.mjs");
const { libraryLinks, hostSteps, planned } = await load("command/reader.mjs");
const node = fileURLToPath(new URL("../node_modules/@tsonic/node-js", import.meta.url));

function supply(api, options, [kind, ...values]) {
    if (kind === "refuse") {
        throw new Error(values[0]);
    }
    if (kind === "fixed") {
        const [id, value] = values;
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
    const methods = {
        function: "linkFunction",
        static: "linkStatic",
        value: "linkValue",
        object: "linkObject",
        field: "linkField",
    };
    api[methods[kind]](options, ...values);
}

export function hostFile(sources, module, output) {
    const file = module.startsWith("src/") && sources.get(module.slice(4))?.native;
    if (!file) {
        throw new Error("Missing Rust compiler host for " + module);
    }
    return planned(output, file);
}

function link(api, request, options, context) {
    const { output, sources, uses, modules } = context;
    const sites = providers(api, request);
    const rows = sites.map(site => ({ ...site, module: site.source }));
    for (const action of libraryLinks(output, uses, rows, modules)) {
        supply(api, options, action);
    }
    for (const site of sites) {
        if (site.runtime !== null || site.instance !== "project") {
            continue;
        }
        const file = hostFile(sources, site.source, output);
        for (const action of hostSteps(site, file)) {
            supply(api, options, action);
        }
    }
}

export async function bootstrap({ sources, output, settings }) {
    const api = await load("dist/index.js");
    const { main, autoImport } = settings;
    const { source, library, requests } = installedSources(new Map([["@tsonic/node-js", node]]), (instance, module) => {
        if (instance !== "project" || !module.startsWith("src/")) {
            return null;
        }
        const row = sources.get(module.slice(4));
        return row === undefined ? null : { instance, module, bytes: Buffer.from(row.text), autoImport, named: null };
    });
    const context = { output: join(output, "out/js"), sources, uses: [], modules: [] };
    const input = await collect(api, false, [source("project", main)], {
        source,
        library,
        slots: api.javaScriptSlots(),
        others(project, rows) {
            context.uses = requests(rows);
            context.modules = described(api, project, context.uses);
        },
    });
    const program = accepted(api, input);
    const choices = api.createChoices();
    api.selectName(choices, position(api, program, "project", main), "main");
    const request = prepared(api, program, choices);
    const options = api.createOptions(false);
    link(api, request, options, context);
    const result = emitted(api, request, options);
    const extra = new Map([["start.mjs", startText(result.exports, ".")]]);
    await write(context.output, result, { runtime: join(js, "dist/runtime"), extra });
    return join(context.output, "start.mjs");
}

export async function buildCommand(directory, reader = null) {
    return bootstrap(await commandPackage(directory, reader));
}

if (import.meta.main) {
    if (process.argv.length !== 3) {
        throw new Error("Usage: node build/bootstrap.mjs NEW_DIRECTORY");
    }
    await buildCommand(resolve(process.argv[2]));
}
