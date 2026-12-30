// Compiles the Tsonic files of a folder and writes the output of them.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as api from "@tsonic/mojo";
import { caseApi, linkDriver } from "./adapter.mjs";
import { scratch } from "./build.mjs";

// The cases and the descriptions belong to the repository of the shared compiler.
const load = path => import(new URL(path, import.meta.resolve("@tsonic/host/build")));
const [{ build, outcomeOf }, { projectOf }] = await Promise.all(
    ["../test/cases/current.mjs", "../test/cases/read.mjs"].map(load),
);
const { inlineDeclarations } = await load("../bootstrap/statements.mjs");
const runtime = fileURLToPath(new URL("../../dist/mojo/tsonic_runtime/", import.meta.url));

export function write(folder, path, content) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
}

// Place the reader facts on each test declaration before checking it.
function described(file, module, source, functions) {
    const declarations = [];
    for (const row of functions) {
        if (row.module !== module || !row.facts) {
            continue;
        }
        const start = source.indexOf("export declare function " + row.name + "(");
        if (start >= 0) {
            declarations.push({ start, facts: row.facts, parameters: row.parameters });
        }
    }
    if (!declarations.length) {
        return source;
    }
    declarations.sort((a, b) => a.start - b.start);
    return inlineDeclarations({ source: file, text: source, declarations }).text;
}

export function checkedProgram(source, { library = false, functions = [] } = {}) {
    const files = readdirSync(source);
    const modules = files
        .filter(file => file.endsWith(".ts"))
        .map(file => {
            const module = file.slice(0, -3),
                text = described(file, module, readFileSync(join(source, file), "utf8"), functions);
            return {
                instance: "app",
                module,
                logical: file,
                path: file,
                text,
            };
        });
    const result = api.checkSource(
        build(caseApi, projectOf({ modules, roots: [["app", "main"]], library, ambient: { app: ["lang:all"] } })),
    );
    if (result.assembly === null) {
        throw new Error(JSON.stringify(outcomeOf(api, result), null, 1));
    }
    return result.assembly;
}

export function compileFolder(source, { library = false, functions = [] } = {}) {
    const assembly = checkedProgram(source, { library, functions });
    const { program } = assembly;
    const options = api.createOptions();
    const linked = linkDriver(program, options);
    if (library) {
        api.programEntries(program).forEach((_, position) => api.selectEntry(options, position));
    }
    for (const { id, source, name } of api.externals(program)) {
        if (linked.has(id)) {
            continue;
        }
        const { link } = functions.find(row => row.module === source && row.name === name);
        api.linkFunction(options, id, ...link);
        api.linkNeeds(options, false);
    }
    const { project, diagnostic } = api.emitMojo(assembly, options);
    if (diagnostic !== null) {
        throw new Error(diagnostic.code + " " + diagnostic.message);
    }
    const out = scratch("program");
    for (const { path, text } of project.files) {
        write(out, path, text);
    }
    cpSync(runtime, join(out, "tsonic_runtime"), { recursive: true });
    for (const file of readdirSync(source)) {
        if (file.endsWith(".mojo")) {
            cpSync(join(source, file), join(out, file));
        }
    }
    return { folder: out, ...project };
}
