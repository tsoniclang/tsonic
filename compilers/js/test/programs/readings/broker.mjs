import { resolve } from "node:path";
import { described, installedSources, step } from "../../../build/first-command.mjs";
import { accepted, collect, emitted, position, prepared, providers } from "../../../build/project.mjs";
import { libraryLinks } from "../../../command/reader.mjs";

// shutdown is the public entry that directly calls retire. Keep the real broker and its driver graph.
export async function broker(api) {
    const name = "@tsonic/common";
    const packages = new Map([
        [name, resolve("../../libs/common")],
        ["@tsonic/platform-js", resolve("../../libs/platform/js")],
        ["@tsonic/node-js", resolve("node_modules/@tsonic/node-js")],
    ]);
    const { source, library, requests } = installedSources(packages);
    const path = "executor/broker.ts";
    const root = source(name, path);
    let uses = [],
        modules = [];
    const input = await collect(api, false, [root], {
        source,
        library,
        slots: api.javaScriptSlots(),
        others(project, rows) {
            uses = requests(rows);
            modules = described(api, project, uses);
        },
    });
    const assembly = accepted(api, input);
    const choices = api.createChoices();
    api.selectName(choices, position(api, assembly, name, path), "shutdown");
    const request = prepared(api, assembly, choices);
    const options = api.createOptions(false);
    const sites = providers(api, request).map(site => ({ ...site, module: site.source }));
    for (const row of libraryLinks(resolve(".temp"), uses, sites, modules)) {
        step(api, options, row);
    }
    return emitted(api, request, options);
}
