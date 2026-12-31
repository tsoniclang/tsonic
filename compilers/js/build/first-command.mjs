// The first build of the command and the programming interface. The released compiler cannot compile them, so this compiler
// does it, with the list of files from `command-package`. The command itself builds the same package afterwards.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { hostFingerprint, hostSteps, libraryLinks, pathTo, planned, readLibraries } from "../command/reader.mjs";
import { commandExports, commandSources, hostRole, root } from "./command-package.mjs";
import { accepted, collect, compilerImports, emitted, prepared, providers, position, write } from "./project.mjs";

import { compilerEntries, state } from "@tsonic/host/build";

// As in the package that the command builds, so that both have the same modules.
const program = "project",
    node = "@tsonic/node-js",
    common = "@tsonic/common";

// The package identity that the command gives to an installed package of the project.
function identity(name, folder) {
    const { version } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    return `${name}@${version}:node_modules/${name}`;
}

// The same installed package source is used for the first build and the reference clients.
export function installedSources(packages, projectSource = () => null, application = root) {
    const files = new Map(),
        settings = new Map();
    const known = name => [...packages.keys()].some(key => key === name || key.startsWith(name + "@"));
    function dependency(name) {
        if (!known(name)) {
            const folder = dirname(createRequire(join(application, "package.json")).resolve(name + "/tsonic.json"));
            packages.set(identity(name, folder), folder);
        }
    }
    function settingsOf(name, folder) {
        if (!settings.has(name)) {
            settings.set(name, JSON.parse(readFileSync(join(folder, "tsonic.json"), "utf8")));
        }
        return settings.get(name);
    }
    function source(instance, module) {
        if (!packages.has(instance)) {
            return projectSource(instance, module);
        }
        const path = join(packages.get(instance), "src", module);
        if (files.has(path)) {
            return files.get(path);
        }
        const variant = path.replace(/\.ts$/, ".js.ts");
        const selected = existsSync(variant) ? variant : path;
        if (!existsSync(selected)) {
            return null;
        }
        const settings = settingsOf(instance, packages.get(instance));
        const names = Array.isArray(settings.targets) ? settings.targets : Object.keys(settings.targets ?? {});
        const targets = existsSync(path)
            ? names
            : names.filter(name => existsSync(path.replace(/\.ts$/, "." + name + ".ts")));
        const internal = settings.internal?.includes(module.slice(0, -3));
        files.set(path, {
            instance,
            module,
            bytes: readFileSync(selected),
            named: null,
            autoImport: settings.autoImport,
            targets,
            shared: selected === path && names.length > 1 && !internal,
        });
        return files.get(path);
    }
    function selected(instance, specifier) {
        const folder = packages.get(instance);
        if (!folder || !specifier.startsWith("./") || !specifier.endsWith(".js")) {
            return undefined;
        }
        const base = realpathSync(join(folder, "src")),
            file = realpathSync(join(base, specifier));
        const path = relative(base, file);
        if (isAbsolute(path) || path === ".." || path.startsWith(".." + sep)) {
            throw new Error("Outside source folder " + specifier);
        }
        return file;
    }
    function library(instance, specifier) {
        if (specifier.startsWith("./") && specifier.endsWith(".js")) {
            const alias = source(instance, specifier.slice(2, -3) + ".ts");
            const folder = packages.get(instance);
            if (!folder || !existsSync(join(folder, "src", specifier))) {
                return alias;
            }
            if (alias) {
                throw new Error("Ambiguous JavaScript source " + specifier);
            }
            return null;
        }
        if (specifier.startsWith("common:")) {
            dependency(common);
        }
        if (specifier.startsWith("platform:")) {
            dependency("@tsonic/platform-js");
        }
        for (const [name, folder] of packages) {
            const prefix = settingsOf(name, folder).name;
            if (specifier === prefix) {
                return source(name, "index.ts");
            }
            if (prefix.endsWith(":") && specifier.startsWith(prefix)) {
                return source(name, specifier.slice(prefix.length) + ".ts");
            }
        }
        return null;
    }
    const requests = rows =>
        rows.map(({ instance, specifier, names }) => ({
            instance,
            specifier,
            names,
            folder: packages.get(instance) ?? application,
            source: selected(instance, specifier),
        }));
    // All four command bootstraps pass this resolver to collect.
    library.drivers = () => {
        const slots = [
            ["launch", "executor/driver", "launch"],
            ["worker", "executor/driver", "worker"],
            ["executor", "executor/driver", "Executor"],
            ["install", "tasks/install", "install"],
            ["frame", "tasks/frame", "frame"],
            ["report", "executor/loop", "reportUncaught"],
            ["host", "host-failure", "raise"],
            ["claim", "host-failure", "claim"],
        ];
        return slots.map(([slot, path, exported]) => {
            const row = library(common, "common:" + path);
            if (row === null) {
                throw new Error("Missing common driver module " + path);
            }
            return { slot, row, exported };
        });
    };
    return { source, library, requests };
}

export function described(api, project, requests, application = root) {
    const { modules, found } = readLibraries(application, requests, api.spelledMembers(project), new Set());
    for (const library of found) {
        if (!library.found) {
            throw new Error(library.reason);
        }
    }
    for (const row of modules) {
        api.describeModule(project, row.instance, row.module, row.native, row.content);
        for (const { id, owner, name, form, arity } of row.bindings ?? []) {
            api.declareBinding(project, id, owner, name, form, arity);
        }
        for (const item of row.items) {
            api[item.members === undefined ? "declareItem" : "declareType"](
                project,
                item.id,
                item.name,
                item.native,
                item.text,
            );
            for (const member of item.members ?? []) {
                api.declareMember(project, member.id, member.native, member.text);
            }
        }
        for (const { name, id } of row.refers) {
            api.referTo(project, name, id);
        }
        for (const { name, id } of row.passes) {
            api.passOn(project, name, id);
        }
        state(api, project, row.facts);
    }
    for (const [position, { instance, specifier }] of requests.entries()) {
        const home = modules.find(row => row.libraries.includes(found[position]));
        api.mapModule(project, instance, specifier, home.instance, home.module);
    }
    return modules;
}

const calls = {
    static: "linkStatic",
    value: "linkValue",
    object: "linkObject",
    field: "linkField",
};
const fixed = { string: "linkText", number: "linkNumber", boolean: "linkTruth" };

export function step(api, options, [name, ...values]) {
    if (name === "refuse") {
        throw new Error(values[0]);
    }
    if (name === "function") {
        const [id, form, specifier, access, member] = values;
        api.linkFunction(options, id, form, api.libraryExport(specifier, access, member));
    } else if (name !== "fixed") {
        api[calls[name]](options, ...values);
    } else if (values[1] === null) {
        api.linkNothing(options, values[0]);
    } else {
        api[fixed[typeof values[1]]](options, ...values);
    }
}

// Command sources and ordinary packages have the same logical module names.
function linkHosts(api, options, project, sites, supplied) {
    const { sources, place } = project,
        hosts = new Map();
    for (const site of sites) {
        if (site.runtime !== null || supplied.has(site.id) || site.instance !== program) {
            continue;
        }
        const row = sources.get(site.source);
        if (!row?.native) {
            continue;
        }
        const role = hostRole(row);
        if (!hosts.has(site.source)) {
            const fingerprint = hostFingerprint(row.text);
            hosts.set(site.source, { role, fingerprint, operations: [] });
        }
        const { id, name, declaringClass, constructs, method, plain } = site;
        const operation = { id, name, declaringClass, constructs, method, plain };
        hosts.get(site.source).operations.push(operation);
        const from = role === "platform" ? planned(place, row.native) : pathTo(place, row.native);
        for (const action of hostSteps(operation, from)) {
            step(api, options, action);
        }
    }
    return hosts;
}

// The text of a file that starts the command, as this compiler writes it for a program. `folder` is the way to the output.
export function startText(entries, folder) {
    const main = compilerEntries(entries, true).find(row => row.name === "main");
    if (!main || main.parameters.length !== 0) {
        throw new Error("Expected one zero-input Direct main");
    }
    if (!/^\.(?:\/[A-Za-z0-9_-]+)*$/.test(folder)) {
        throw new Error("Invalid compiler folder");
    }
    const path = JSON.stringify(folder + "/" + main.module);
    return `#!/usr/bin/env node
import { setSourceMapsSupport } from "node:module";
setSourceMapsSupport(true, { nodeModules: true });
const { main } = await import(${path});
main();
`;
}

// Writes the program into the new folder `directory` and gives its exports. `place` is where this folder will be, `further` has
// files that are not in `command`, and `installed` is the folder of `@tsonic/node-js`.
export async function firstCommand(
    api,
    directory,
    place,
    { exports, further = [], application, installed = join(application ?? root, "node_modules", node) } = {},
) {
    const sources = await commandSources(further),
        selected = Object.entries(exports ?? (await commandExports()));
    const packages = new Map([[identity(node, installed), installed]]);
    const {
        source,
        library: imported,
        requests,
    } = installedSources(
        packages,
        (instance, module) => {
            const row = sources.get(module);
            return row === undefined
                ? null
                : { instance, module, bytes: Buffer.from(row.text), autoImport: compilerImports, named: null };
        },
        application,
    );
    let modules = [],
        uses = [];
    const project = await collect(
        api,
        false,
        selected.map(([path]) => source(program, path)),
        {
            source,
            library: imported,
            slots: api.javaScriptSlots(),
            others: (project, rows) => {
                uses = requests(rows);
                modules = described(api, project, uses, application);
            },
        },
    );
    const checked = accepted(api, project),
        choices = api.createChoices(),
        options = api.createOptions(false);
    for (const [path, names] of selected) {
        for (const name of names) {
            api.selectName(choices, position(api, checked, program, path), name);
        }
    }
    const request = prepared(api, checked, choices),
        sites = providers(api, request);
    const supplied = new Set();
    for (const row of libraryLinks(
        application ?? place,
        uses,
        sites.map(site => ({ ...site, module: site.source })),
        modules,
    )) {
        if (row[0] === "function") {
            supplied.add(row[1]);
        }
        step(api, options, row);
    }
    const hosts = linkHosts(api, options, { sources, place }, sites, supplied);
    const made = emitted(api, request, options);
    await write(directory, made);
    await writeFile(join(directory, "hosts.json"), JSON.stringify([...hosts]) + "\n");
    return made.exports;
}
