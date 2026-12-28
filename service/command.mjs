// The JavaScript bootstrap links project hosts by checked module identity.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const calls = { function: "linkFunction", static: "linkStatic", value: "linkValue", object: "linkObject", field: "linkField" };
const fixed = { string: "linkText", number: "linkNumber", boolean: "linkTruth" };

function supply(api, options, [operation, ...args]) {
    if (operation === "refuse") throw Error(args[0]);
    if (operation !== "fixed") api[calls[operation]](options, ...args);
    else if (args[1] === null) api.linkNothing(options, args[0]);
    else api[fixed[typeof args[1]]](options, ...args);
}

export async function compileCommand(javascript, command, sources) {
    const load = path => import(pathToFileURL(join(javascript, path)));
    const api = await load("dist/index.js");
    const { installedSources, described, startText } = await load("scripts/first-command.mjs");
    const { accepted, collect, compilerImports, emitted, position, prepared, providers, write } = await load("scripts/project.mjs");
    const { libraryLinks, planned } = await load("command/reader.mjs");
    const output = join(command, "out/js");
    const { main } = JSON.parse(readFileSync(join(command, "tsonic.json"), "utf8"));
    const hosts = new Map();
    for (const [path, row] of sources) {
        if (row.native === null) continue;
        const host = path === "backend/libraries/tool.ts" ? join(command, "bootstrap/libraries/tool.mjs") : row.native;
        hosts.set("src/" + path, host);
    }
    const node = "@tsonic/node-js";
    const packages = new Map([[node, join(command, "node_modules", node)]]);
    const { source, library, requests } = installedSources(packages, (instance, module) => {
        if (instance !== "project" || !module.startsWith("src/")) return null;
        const bytes = readFileSync(join(command, module));
        return { instance, module, bytes, autoImport: compilerImports, named: null };
    });
    let modules, uses;
    const project = await collect(api, false, [source("project", main)], {
        source, library,
        others(project, rows) {
            uses = requests(rows);
            modules = described(api, project, uses);
        }
    });
    const program = accepted(api, project);
    const choices = api.createChoices();
    api.selectName(choices, position(api, program, "project", main), "main");
    const request = prepared(api, program, choices);
    const options = api.createOptions(false);
    const sites = providers(api, request);
    const rows = sites.map(site => ({ ...site, module: site.source }));
    for (const action of libraryLinks(output, uses, rows, modules)) supply(api, options, action);
    for (const site of sites) {
        if (site.runtime !== null || site.instance !== "project") continue;
        const host = hosts.get(site.source);
        if (!host) throw Error("No Rust command host for " + site.id);
        api.linkFunction(options, site.id, "native", planned(output, host), "named", site.name);
    }
    const result = emitted(api, request, options);
    const extra = new Map([["start.mjs", startText(result.exports, ".")]]);
    await write(output, result, { runtime: join(javascript, "dist/runtime"), extra });
}
