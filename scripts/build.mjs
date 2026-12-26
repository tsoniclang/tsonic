// Assemble the command as a Tsonic project for the existing JavaScript host.
import { mkdir, mkdtemp, readdir, readFile, writeFile, symlink } from "node:fs/promises";
import { dirname, join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const action = process.argv[2];
if (!["check", "build"].includes(action)) throw new Error("Expected check or build");
const siblings = process.env.TSONIC_WORKSPACE;
const dependency = (name, folder) => resolve(siblings ? join(siblings, folder) : "node_modules/@tsonic/" + name);
const host = process.env.TSONIC_HOST ? resolve(process.env.TSONIC_HOST) : dependency("host", "tsonic");
const js = dependency("javascript", "tsonic-js");
const { portable } = await import(pathToFileURL(join(host, "bootstrap/project.mjs")));
const { targetSources } = await import(pathToFileURL(join(host, "bootstrap/target-sources.mjs")));
const { files, spec } = await portable();
const external = new Map(spec.modules.map(row => [row.source, row.rules]));
await mkdir(".temp", { recursive: true });
const root = await mkdtemp(resolve(".temp/csharp-"));
async function put(file, content) {
    const path = join(root, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, {flag:"wx"});
}
async function add(path, bytes) {
    const body = bytes.toString().replace(/^import .* from "tsonic\/core";\n/m, "")
        .replace(/ from "@([a-z0-9/-]+)";/g, (_, name) => {
            const to = name.startsWith("command/") ? name : "frontend/" + name;
            const relative = posix.relative(posix.dirname(path), to);
            return ' from "' + (relative.startsWith(".") ? relative : "./" + relative) + '";';
        });
    await put("src/" + path, body);
}
async function source(path, bytes, rules) {
    await add(path, bytes);
    if (!rules) return;
    const stem = "src/" + path.slice(0,-3);
    await put(stem + ".rules.json", JSON.stringify(rules));
    const names = [...new Set(Object.keys(rules).map(key => key.split(".")[0]))];
    const module = posix.relative(dirname(join(root, stem)), join(js,"dist/compiler/platform.mjs"));
    await put(stem + ".mjs", 'export { ' + names.join(", ") + ' } from ' + JSON.stringify(module) + ';\n');
}
for (const {path, bytes} of files) await source("frontend/" + path, bytes, external.get(path));
const target = [];
await targetSources(resolve("."), (path, bytes, native) => target.push([path, bytes, native?.rules]), () => {});
for (const [path, bytes, rules] of target) await source("backend/" + path, bytes, rules);
for (const folder of ["command","backend/command","backend/libraries"]) {
    const base = folder === "command" ? join(host,folder) : folder.slice(8);
    for (const name of (await readdir(base,{recursive:true})).sort()) {
        const path = join(folder,name);
        if (name.endsWith(".ts")) await add(path, await readFile(join(base,name)));
        if (path === "backend/libraries/tool.mjs") await put("src/" + path, "export * from " + JSON.stringify(posix.relative(dirname(join(root,"src",path)), resolve(base,name))) + ";\n");
        else if (name.endsWith(".rules.json") || name.endsWith(".mjs")) await put("src/" + path,await readFile(join(base,name)));
    }
}
await put("package.json", JSON.stringify({private:true,type:"module",dependencies:{"@tsonic/node-js":"file:../node-js"}}));
await mkdir(join(root,"node_modules/@tsonic"),{recursive:true});
await symlink(dependency("node-js","node-js"),join(root,"node_modules/@tsonic/node-js"));
await put("tsonic.json",JSON.stringify({main:"src/backend/command/main.ts",targets:["js"]}));
const result = spawnSync(process.execPath,[join(js,"dist/start.mjs"),action],{cwd:root,stdio:"inherit"});
if (result.error) throw result.error;
if (result.status === 0 && action === "build") console.log(join(root,"out/js/start.mjs"));
process.exitCode = result.status ?? 1;
