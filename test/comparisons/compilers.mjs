import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { frontend } from "../../bootstrap/project.mjs";
import { namesOf } from "../../bootstrap/statements.mjs";
import { limits } from "../cases/read.mjs";
import { providersFor } from "./providers.mjs";

const host = "@tsonic/host";
const evidence = { artifact: "platform", dependencyClosure: "platform", importOnlyRun: process.version, inert: true, profile: "Node" };

// Checks two small programs with the compiler that was made, and prints what it says and what the backend writes.
const client = seed => `import { readFileSync } from "node:fs";
const api = {};
for (const { name, module } of JSON.parse(readFileSync("out/manifest.json", "utf8")).${seed ? "entries" : "exports"}) api[name] = (await import("./out/" + module))[name];
function check(text) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 10);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "a.ts", new TextEncoder().encode(text));
    api.addRoot(project, "app", "a.ts");
    return api.checkSource(project);
}
const sum = "export function sum(n: int32): int32 { let s = 0; for (let i = 0; i < n; i += 1) s += i * i; return s; }";
const { program } = check(sum);
console.log(JSON.stringify([api.programModules(program), api.programEntries(program), check(sum.replace("i * i", "i < n")).diagnostics]));
if (api.emitJavaScript !== undefined) {
    const options = api.createOptions(false);
    api.selectName(options, 0, "sum");
    for (const { path, text } of api.emitJavaScript(program, options).project.files) console.log(path + "\\n" + text);
}
`;

// The functions of the platform, as the backend was built with them.
async function platform(backend) {
    const folder = join(backend, "dist/compiler"), files = { "out/platform.mjs": await readFile(join(folder, "platform.mjs")) };
    for (const name of await readdir(join(folder, "platform"))) files["out/platform/" + name] = await readFile(join(folder, "platform", name));
    return files;
}

function moduleOf(instance, module, bytes, external, seed) {
    return { instance, module, logical: module, path: module, bytes, ...external && (seed ? { contract: external } : namesOf(external)) };
}

// `seed` is for 0.2.0, which needs declarations of the names that the language has now.
async function compiler(backend, combined, seed) {
    const { files, spec } = await frontend(undefined, undefined, seed), { modules: declared } = spec, maps = [];
    const modules = files.map(({ path, bytes, external }) => moduleOf(host, path, bytes, external, seed));
    const provided = [...declared], roots = [[host, "index.ts"]];
    if (combined) {
        const { target } = await import(pathToFileURL(join(backend, "scripts/target.mjs")));
        const { extend, contracts } = seed ? target : target.today;
        await extend((path, bytes, external) => modules.push(moduleOf(target.instance, path, bytes, external, seed)),
            (specifier, path) => maps.push([target.instance, specifier, [host, path]]));
        provided.push(...contracts);
        roots.push([target.instance, target.target]);
    }
    return {
        modules, roots: modules.map(row => [row.instance, row.module]), library: true, maps,
        limits, exports: { roots }, worker: false, providers: provided.flatMap(row => providersFor(row, "./platform.mjs", evidence)),
        files: { ...await platform(backend), "client.mjs": client(seed) }, runs: [{ arguments: ["client.mjs"] }],
    };
}

// The compilers themselves. The backend includes the frontend.
export function compilers(backend) {
    const both = async combined => ({ ...await compiler(backend, combined, false), released: await compiler(backend, combined, true) });
    return new Map([["compilers/frontend", () => both(false)], ["compilers/backend", () => both(true)]]);
}
