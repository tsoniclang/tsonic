import { mkdir, mkdtemp, readFile, writeFile, symlink } from "node:fs/promises";
import { dirname, join, posix, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { commandPackage, dependency, host, root } from "./command-package.mjs";

const action = process.argv[2];
if (!["check", "build"].includes(action)) throw new Error("Expected check or build");
const js = dependency("javascript","tsonic-js");
const platformCheck = action === "check" && process.argv[3] === "--platform";
const { sources, links } = await commandPackage(platformCheck);
const cases = process.argv[3] === "--cases";
const fixtures = new Map();
if (cases) {
    for (const [unit, name] of [["ticket-uses", null], ["ticket", "ticketProgram"], ["ending", "failingTicketProgram"]]) {
        const path = "test/program/ownership/" + unit + ".tsonic.ts";
        const text = await readFile(join(host, path), "utf8");
        sources.set(path, text.replaceAll('from "../../../src/', 'from "../../../frontend/'));
        if (name !== null) fixtures.set("src/" + path, [name]);
    }
}
await mkdir(".temp", { recursive: true });
const cwd = await mkdtemp(resolve(".temp/csharp-"));
async function put(file, content) {
    const path = join(cwd, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, {flag:"wx"});
}
// A JS check resolves provider names even when it emits no files.
// Adapt only the private catalog signatures for that host.
if (platformCheck) {
    for (const file of ["tool.mjs", "packages/assets.mjs"]) {
        sources.set("backend/libraries/" + file, await readFile(join(root, "libraries", file)));
    }
    const bridge = JSON.stringify(posix.relative(join(cwd,"src/frontend/platform"), join(js,"dist/compiler/platform.mjs")));
    const wide = JSON.parse(sources.get("frontend/platform/wide.rules.json"));
    const direct = Object.keys(wide).filter(key => !["Wide","wideWords","highWord"].includes(key));
    await put("src/frontend/platform/wide.mjs", `import { wideInteger, wideBits, wideWord } from ${bridge};
export { ${direct.join(", ")} } from ${bridge};
export const Wide = wideWord(0).constructor;
export function wideWords(high, low) { return wideInteger({high,low}); }
export function highWord(word) { return wideBits(word).high; }
`);
    await put("src/frontend/platform/ieee.mjs", `const view = new DataView(new ArrayBuffer(8));
export function doubleBits(value) { view.setFloat64(0,value); return view.getBigUint64(0); }
export function singleBits(value) { view.setFloat32(0,value); return view.getUint32(0); }
export function doubleFrom(bits) { view.setBigUint64(0,bits); return view.getFloat64(0); }
export function singleFrom(bits) { view.setUint32(0,bits); return view.getFloat32(0); }
`);
}
for (const [file, data] of sources) {
    if (file === "backend/libraries/tool.mjs") {
        const target = posix.relative(dirname(join(cwd,"src",file)), join(root,"libraries/tool.mjs"));
        await put("src/" + file, "export * from " + JSON.stringify(target) + ";\n");
    } else await put("src/" + file, data);
}
for (const [stem,names] of links) {
    const module = posix.relative(dirname(join(cwd,"src",stem)), join(js,"dist/compiler/platform.mjs"));
    await put("src/" + stem + ".mjs", 'export { ' + names.join(", ") + ' } from ' + JSON.stringify(module) + ';\n');
}
await put("package.json", JSON.stringify({private:true,type:"module",dependencies:{"@tsonic/node-js":"file:../node-js"}}));
await mkdir(join(cwd,"node_modules/@tsonic"),{recursive:true});
await symlink(dependency("node-js","node-js"),join(cwd,"node_modules/@tsonic/node-js"));
function entry(path) {
    const names = [...sources.get(path).toString().matchAll(/^export function (\w+)\(/gm)].map(match => match[1]);
    return ["src/" + path, names];
}
const exports = Object.fromEntries([entry("backend/src/index.ts"), ...fixtures]);
if (cases && process.argv[4] !== "--ticket") {
    const [path, names] = entry("frontend/index.ts");
    exports[path] = names;
}
await put("tsonic.json", JSON.stringify(cases ? { targets: { js: { exports } } } :
    {main:"src/backend/command/main.ts",targets:["js"]}));
const result = spawnSync(process.execPath,[join(js,"dist/start.mjs"),action],{cwd,stdio:"inherit"});
if (result.error) throw result.error;
if (result.status === 0 && action === "build") console.log(join(cwd, cases ? "out/js/manifest.json" : "out/js/start.mjs"));
process.exitCode = result.status ?? 1;
