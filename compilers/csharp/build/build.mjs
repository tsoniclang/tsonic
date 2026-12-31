import { mkdir, mkdtemp, readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { join, posix, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { assemble, runtimeSources } from "./target.mjs";
import { commandPackage, dependency, host } from "./command-package.mjs";

const action = process.argv[2];
if (!["check", "build"].includes(action)) {
    throw new Error("Expected check or build");
}
// The Node package exposes the shared frontend. The separate command build needs the SDK providers.
if (action === "build" && process.argv[3] === "--package") {
    const { build } = await import(pathToFileURL(join(host, "bootstrap/build.mjs")));
    await build({ roots: [join(host, "src"), join(host, "bootstrap"), "build", "package.json"] });
    process.exit(0);
}
const platformCheck = action === "check" && process.argv[3] === "--platform";
if (platformCheck) {
    const bootstrap = process.env.TSONIC_CSHARP_COMMAND;
    if (!bootstrap) {
        throw Error("Set TSONIC_CSHARP_COMMAND to the built bootstrap");
    }
    await mkdir(".temp", { recursive: true });
    const stage = await mkdtemp(resolve(".temp/catalog-"));
    const cwd = join(stage, "command");
    const runtime = join(stage, "runtime");
    await assemble(cwd, process.env.TSONIC_NODE_NATIVE ?? dependency("node-native", "libs/modules/node/native"));
    await runtimeSources(runtime);
    const env = { ...process.env, TSONIC_CSHARP_RUNTIME: runtime };
    for (const [command, ...args] of [
        ["dotnet", "restore", "Command.csproj", "--disable-build-servers"],
        [process.execPath, resolve(bootstrap), "check"],
    ]) {
        const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
        if (result.error) {
            throw result.error;
        }
        if (result.status !== 0) {
            process.exit(result.status ?? 1);
        }
    }
    process.exit(0);
}
const { sources, links } = await commandPackage(false);
const cases = process.argv[3] === "--cases";
const fixtures = new Map();
if (cases) {
    const files = ["test/lowering/proof.tsonic.ts"];
    for (const folder of ["test/program/ownership", "test/evaluate/client"]) {
        for (const file of await readdir(join(host, folder), { recursive: true })) {
            if (file.endsWith(".tsonic.ts")) {
                files.push(posix.join(folder, file.replaceAll("\\", "/")));
            }
        }
    }
    for (const path of files) {
        const prefix = posix.relative(posix.dirname(path), ".");
        const text = await readFile(join(host, path), "utf8");
        sources.set(path, text.replaceAll(`from "${prefix}/src/`, `from "${prefix}/frontend/`));
    }
    fixtures.set("src/backend/src/layout/platform.ts", ["className", "valueName"]);
    fixtures.set("src/test/program/ownership/ticket.tsonic.ts", ["ticketAssembly"]);
    fixtures.set("src/test/program/ownership/ending.tsonic.ts", ["failingTicketAssembly"]);
}
await mkdir(".temp", { recursive: true });
const cwd = await mkdtemp(resolve(".temp/csharp-"));
function entry(path) {
    const names = [
        ...sources
            .get(path)
            .toString()
            .matchAll(/^export function (\w+)\(/gm),
    ].map(match => match[1]);
    return ["src/" + path, names];
}
const exports = Object.fromEntries([entry("backend/src/index.ts"), ...fixtures]);
if (cases && process.argv[4] !== "--ticket") {
    const [path, names] = entry("frontend/index.ts");
    exports[path] = names;
}
const { bootstrap } = await import("./bootstrap.mjs");
const output = join(cwd, "out/js");
await bootstrap(action, sources, links, cases ? exports : { "src/backend/command/main.ts": ["main"] }, output);
if (action === "build") {
    console.log(join(output, cases ? "manifest.json" : "start.mjs"));
}
