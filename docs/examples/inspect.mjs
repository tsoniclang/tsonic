import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { compile, loadCompiler } from "@tsonic/host/build";

// Link the reader once. A service can reuse this directory for many projects.
await mkdir(".temp", {recursive:true});
const root = await mkdtemp(".temp/pixels-");
const compiler = join(root, "compiler");
await compile(compiler, root, {
    instance: "pixel-reader",
    bridges: ["inspect.ts"],
    async extend(add) { add("inspect.ts", await readFile(new URL("inspect.ts", import.meta.url))); }
});
const api = await loadCompiler(compiler);
const key = name => api.moduleKey("pixels", name);

async function input(name) {
    const bytes = await readFile(new URL(name, import.meta.url));
    return api.projectSource(key(name), name, "docs/examples/" + name, bytes, null);
}

const limits = api.projectLimits(8, 65536, 10000, 20, 256, 1000000, 256, 10000, 64, 1000000);
const project = api.application(key("main.ts"), [await input("main.ts"), await input("tick.ts")], [], limits, true);
const result = api.checkSource(project);
const kind = api.outcomeKind(result);

if (kind === "Accepted") {
    const program = api.checkedProgram(result);
    const entries = Array.from({length:api.entryCount(result)}, (_,i) => api.describeEntry(program,i));
    const main = entries.find((_,i) => api.isMain(program,i));
    console.log("Entry", main.name, "returns", main.result);
    for (const [i, entry] of entries.entries()) {
        console.log(entry.name, "exits", entry.exits, "cleanups", entry.cleanups);
        for (let node = 0; node < entry.nodes; ++node) {
            for (let slot = 0; ; ++slot) {
                const arg = api.callArgument(program,i,node,slot);
                if (!arg) break;
                if (arg.access === "MutArgument") {
                    console.log(entry.name, "->", arg.target, arg.text.slice(arg.start,arg.end), arg.access, arg.place);
                }
            }
        }
    }
} else {
    process.exitCode = 1;
    if (kind === "Invalid") console.error(api.inputIssue(result), api.inputField(result));
    else if (kind === "Limited") console.error(api.limitDimension(result), api.limitOperation(result));
    else for (let i = 0; i < api.diagnosticCount(result); ++i) {
        console.error(api.diagnosticPath(result,i), api.diagnosticLine(result,i)+1, api.diagnosticColumn(result,i)+1,
            api.diagnosticCode(result,i));
    }
}
