import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { namesOf } from "../../bootstrap/statements.mjs";
import { limits } from "../cases/read.mjs";
import { providersFor } from "./providers.mjs";

const instance = "project";
const entries = ["renderMarkdown", "convertData", "renderTemplate", "fillArchetype", "buildSite"];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

// Makes every site with a fixed time and prints a digest of each of its files.
function client(folder, sites) {
    return `import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
const { module } = JSON.parse(readFileSync("out/manifest.json", "utf8")).entries.find(entry => entry.name === "buildSite");
const { buildSite } = await import("./out/" + module);
for (const site of ${JSON.stringify(sites)}) {
    const target = resolve("sites", site);
    mkdirSync(target, { recursive: true });
    buildSite(JSON.stringify({ source: join(${JSON.stringify(folder)}, site), target, standard: ${JSON.stringify(join(folder, "layouts"))}, environment: "production" }), 1780369445);
    for (const name of readdirSync(target, { recursive: true }).sort()) {
        if (statSync(join(target, name)).isFile()) console.log(site, name, createHash("sha256").update(readFileSync(join(target, name))).digest("hex"));
    }
}
`;
}

async function natives(folder) {
    const names = (await readdir(join(folder, "native"))).sort();
    return Object.fromEntries(await Promise.all(names.map(async name => ["native/" + name, await readFile(join(folder, "native", name))])));
}

async function sitesOf(folder) {
    const examples = (await readdir(join(folder, "examples"))).map(name => join("examples", name));
    const tested = (await readdir(join(folder, "test/sites"))).map(name => join("test/sites", name, "site"));
    return [...examples, ...tested].filter(path => existsSync(join(folder, path, "hugo.toml"))).sort();
}

async function project(folder) {
    const { modules: declared } = await import(pathToFileURL(join(folder, "native/library.mjs")));
    const files = await natives(folder), modules = [], providers = [];
    const add = (module, bytes, names = {}) => modules.push({ instance, module, logical: module, path: module, bytes, ...names });
    const sources = (await readdir(join(folder, "src"), { recursive: true })).filter(path => path.endsWith(".ts") && path !== "main.ts").sort();
    for (const path of ["main.ts", ...sources]) add("src/" + path, await readFile(join(folder, "src", path)));
    for (const { name, text, operations } of declared) {
        const source = "src/native/" + name + ".ts", artifact = digest(files["native/" + name + ".mjs"]);
        const row = { source, revision: digest(text), text, operations: operations.map(({ start, parameters, failure }) =>
            ({ start, parameters, failure, affinity: "Independent", reentrant: false, obligation: null })) };
        add(source, Buffer.from(text), namesOf(row));
        const evidence = { artifact, dependencyClosure: artifact, importOnlyRun: process.version, inert: true, profile: "Node" };
        providers.push(...providersFor(row, "../native/" + name + ".mjs", evidence));
    }
    return {
        modules, roots: [[instance, "src/main.ts"]], library: true, maps: [], prelude: true, limits, exports: entries, worker: false, providers,
        files: { ...files, "client.mjs": client(folder, await sitesOf(folder)) }, runs: [{ arguments: ["client.mjs"] }],
    };
}

export function tsumo(folder) {
    return new Map(folder === null ? [] : [["tsumo/engine", () => project(folder)]]);
}
