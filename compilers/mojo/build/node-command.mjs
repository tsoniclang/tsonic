// Build the command and its API with the same JavaScript compiler. A declaration
// gets a native implementation only from the package reader or the compiler host table.
import { readFile, realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as api from "@tsonic/javascript";
import { commandSources, javascript } from "./command-package.mjs";

const { installedSources, described, startText } = await import(new URL("build/first-command.mjs", javascript));
const { accepted, collect, emitted, prepared, providers, position, write } = await import(
    new URL("build/project.mjs", javascript)
);
const { compilerIndex } = await import(new URL("build/load-compiler.mjs", javascript));
const { libraryLinks, pathTo } = await import(new URL("command/reader.mjs", javascript));

const calls = {
    function: "linkFunction",
    static: "linkStatic",
    value: "linkValue",
    object: "linkObject",
    field: "linkField",
};
const fixed = { string: "linkText", number: "linkNumber", boolean: "linkTruth" };

function bind(options, [operation, ...args]) {
    if (operation === "refuse") {
        throw new Error(args[0]);
    }
    if (operation !== "fixed") {
        api[calls[operation]](options, ...args);
    } else if (args[1] === null) {
        api.linkNothing(options, args[0]);
    } else {
        api[fixed[typeof args[1]]](options, ...args);
    }
}

const declared = async file =>
    Array.from((await readFile(file, "utf8")).matchAll(/^export function (\w+)/gm), ([, name]) => name);
const root = await realpath(process.argv[2] ?? "."),
    output = join(root, "out/js"),
    folder = join(output, "compiler");
const { autoImport, main } = JSON.parse(await readFile(join(root, "tsonic.json"), "utf8"));
const entries = [
    [main, ["main"]],
    ["src/frontend/index.ts", await declared(new URL("host.d.ts", import.meta.resolve("@tsonic/host/build")))],
    ["src/backend/src/index.ts", await declared(new URL("target.d.ts", import.meta.url))],
];
const sources = await commandSources(),
    node = "@tsonic/node-js",
    program = "project";
sources.get(main.slice(4)).text = await readFile(join(root, main), "utf8");
const { source, library, requests } = installedSources(
    new Map([[node, join(root, "node_modules", node)]]),
    (instance, module) => {
        const row = sources.get(module.slice(4));
        if (!row) {
            return null;
        }
        return { instance, module, bytes: Buffer.from(row.text), autoImport, named: null };
    },
);
let modules = [],
    uses = [];
const project = await collect(
    api,
    false,
    entries.map(([path]) => source(program, path)),
    {
        source,
        library,
        slots: api.javaScriptSlots(),
        others(project, rows) {
            uses = requests(rows);
            modules = described(api, project, uses);
        },
    },
);
const checked = accepted(api, project),
    choices = api.createChoices(),
    options = api.createOptions(false);
for (const [path, names] of entries) {
    for (const name of names) {
        api.selectName(choices, position(api, checked, program, path), name);
    }
}
const request = prepared(api, checked, choices),
    sites = providers(api, request),
    supplied = new Set();
for (const row of libraryLinks(
    folder,
    uses,
    sites.map(site => ({ ...site, module: site.source })),
    modules,
)) {
    if (row[0] === "function") {
        supplied.add(row[1]);
    }
    bind(options, row);
}
for (const { instance, source, runtime, id, name, declaringClass, constructs, method, plain } of sites) {
    if (runtime != null || supplied.has(id) || instance !== program) {
        continue;
    }
    const host = sources.get(source.slice(4))?.native;
    if (!host) {
        continue;
    }
    if (method && !plain) {
        api.linkFunction(options, id, "native", "", "object", name);
    } else {
        api.linkFunction(
            options,
            id,
            constructs ? "native new" : "native",
            pathTo(folder, host),
            "named",
            declaringClass ?? name,
        );
        if (declaringClass != null && !constructs) {
            api.linkStatic(options, name);
        }
    }
}
const made = emitted(api, request, options);
await write(folder, made);
await writeFile(join(output, "start.mjs"), startText(made.exports, "./compiler"));
await writeFile(join(output, "index.mjs"), compilerIndex(made.exports));
