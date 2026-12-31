// A project of the frontend for the scripts, which know all their files. `api` has the functions of a compiler of any
// generation. The command does this for a package on the disk, with its settings and its findings.
import { program as compilerName } from "../command/reader.mjs";
import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The generated platform source and the compiler interface files export one function per line.
export const declaredFunctions = text =>
    Array.from(text.matchAll(/^export (?:declare )?function (\w+)/gm), ([, name]) => name);

// These are the imports of the compiler package, including its platform declarations.
export const compilerImports = ["lang:defaults", "lang:classes", "lang:capabilities", "common:prelude"];

function importsOf(api, project, instance, list) {
    const file = "tsonic.json";
    const text = JSON.stringify(list);
    api.beginAutoImports(project, instance, file, 0, text.length);
    let offset = 1;
    for (const name of list) {
        const end = offset + JSON.stringify(name).length;
        api.useAmbient(project, instance, name, file, offset, end);
        offset = end + 1;
    }
}

// Makes a project from sources { instance, module, bytes, autoImport? }.
// Authored bytes carry their own contracts.
//   source(instance, module)      the source of a path, or null
//   library(instance, specifier)  the source that a name means, or null
//   others(project, rows)         answers the names that are left
export async function collect(
    api,
    application,
    roots,
    { source = () => null, library = () => null, others, drivers, slots = null },
) {
    const project = api.createProject(application),
        added = new Set();
    api.limitSource(project, 4096, 64 * 1024 * 1024, 4_000_000, 200);
    api.limitAnalysis(project, 512, 500_000_000, 100_000);
    api.limitEvaluation(project, 10_000_000, 256, 32 * 1024 * 1024);
    if (others) {
        api.nativeEnding(project, ".js");
        api.nativeSlots(project, slots);
    }
    const configured = new Set();
    const add = ({ instance, module, bytes, autoImport, targets = ["js"], shared }) => {
        if (!configured.has(instance)) {
            configured.add(instance);
            if (autoImport !== undefined) {
                importsOf(api, project, instance, autoImport);
            }
        }
        const key = instance + " " + module;
        if (added.has(key)) {
            return;
        }
        added.add(key);
        api.addModule(project, instance, module, bytes);
        // This bootstrap builds the JavaScript command. No other backend is selected here.
        api.useTarget(project, instance, module, "js");
        for (const name of targets) {
            api.offerTarget(project, instance, module, false, name);
        }
        if (shared) {
            api.shareModule(project);
        }
    };
    for (const row of roots) {
        add(row);
        api.addRoot(project, row.instance, row.module);
    }
    drivers?.(api, project);
    if (library.drivers) {
        for (const { slot, row, exported } of library.drivers()) {
            add(row);
            api.addDriver(project, slot, row.instance, row.module, exported);
        }
    }
    const answer = ({ instance, specifier, path }) => {
        const found = path === null ? library(instance, specifier) : source(instance, path);
        if (path === null && found === null) {
            return false;
        }
        if (found === null) {
            throw new Error("There is no source " + path);
        }
        add(found);
        if (path === null) {
            api.mapModule(project, instance, specifier, found.instance, found.module);
            for (const name of found.targets ?? ["js"]) {
                api.offerTarget(project, instance, specifier, true, name);
            }
        }
        return true;
    };
    for (;;) {
        const { state, rows } = api.wantedModules(project);
        if (state !== "open") {
            return project;
        }
        // Every row is answered before the next question, so this must not stop at the first one.
        if (rows.filter(answer).length > 0) {
            continue;
        }
        if (others === undefined) {
            throw new Error("There is no module " + rows[0].specifier);
        }
        await others(project, rows);
        return project;
    }
}

// The checked program. The scripts compile sources without a mistake, so a finding ends them.
export function accepted(api, project) {
    const { assembly, issue, limit, diagnostics } = api.checkSource(project);
    if (assembly !== null) {
        return assembly;
    }
    const rows = diagnostics.map(({ code, site, spelling, reason }) => [
        site.path + ":" + (site.line + 1) + ":" + (site.column + 1),
        code,
        spelling,
        reason,
    ]);
    throw new Error(
        rows.length > 0
            ? rows.map(row => row.filter(part => part !== null).join(" ")).join("\n")
            : JSON.stringify(issue ?? limit, (_, value) => (typeof value === "bigint" ? value.toString() : value)),
    );
}

// The position of a module in the program. The functions that select an export take it as the root.
export function position(api, assembly, instance, module) {
    const found = api
        .programModules(assembly.program)
        .findIndex(row => row.instance === instance && row.module === module);
    if (found === -1) {
        throw new Error("The program has no module " + module);
    }
    return found;
}

export function prepared(api, assembly, choices) {
    const { request, issue } = api.prepareJavaScript(assembly, choices);
    if (issue !== null) {
        throw new Error("Entry selection " + issue.reason + " at " + issue.position);
    }
    return request;
}

// Supply one implementation per id. The compiler checks it at each application.
export function providers(api, request) {
    const sites = new Map();
    for (const site of api.externals(request)) {
        if (!sites.has(site.id)) {
            sites.set(site.id, site);
        }
    }
    return [...sites.values()];
}

export function emitted(api, request, options) {
    const { project, diagnostic, internal } = api.emitJavaScript(request, options);
    if (diagnostic === null) {
        return project;
    }
    throw new Error(diagnostic.code + " " + diagnostic.message + (internal ? ": " + internal.cause.message : ""));
}

// Runtime modules import one another by their installed names.
export async function runtimeFiles(root = fileURLToPath(new URL("../runtime/", import.meta.url))) {
    const files = new Map();
    for (const path of (await readdir(root, { recursive: true })).sort()) {
        if (!path.endsWith(".mjs")) {
            continue;
        }
        const name = basename(path);
        if (files.has(name)) {
            throw new Error("Duplicate runtime file " + name);
        }
        files.set(name, join(root, path));
    }
    return files;
}

// Writes an output into a new folder. `runtime` is the folder with the runtime files, and `extra` has further files by their path.
export async function write(folder, project, { runtime, extra = new Map() } = {}) {
    const { profile, launcher, exports, bindings } = project;
    const manifest = { target: "js", program: compilerName(), profile, start: launcher, exports, bindings };
    const files = [...project.files, ...project.declarations].map(({ path, text }) => [path, text]);
    files.push(...extra, ["manifest.json", JSON.stringify(manifest, null, 2) + "\n"]);
    await mkdir(dirname(folder), { recursive: true });
    await mkdir(folder);
    for (const [path, content] of files) {
        await mkdir(dirname(join(folder, path)), { recursive: true });
        await writeFile(join(folder, path), content, { flag: "wx" });
    }
    if (project.runtime.length > 0) {
        const sources = await runtimeFiles(runtime);
        await mkdir(join(folder, "runtime"));
        for (const name of project.runtime) {
            await copyFile(sources.get(name), join(folder, "runtime", name));
        }
    }
}
