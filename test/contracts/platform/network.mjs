import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dlopen } from "node:ffi";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { network } from "../../../platform-rust/service/network.mjs";
import { prepareLibrary, packLibrary } from "../../../host/index.mjs";
import { configuration } from "../../../host/scripts/configuration.mjs";

const platform = new URL("../../../platform-rust/", import.meta.url);
const host = new URL("../../../host/", import.meta.url);
const fixture = new URL("network/", import.meta.url);
const { roots, ...settings } = network({ resolution: true, sockets: true });
const project = resolve(process.argv[3]);
const load = (base, path) => readFileSync(new URL(path, base));
const options = {
    ...settings, prefix: "sample", systems: [process.platform === "darwin" ? "macos" : "linux"],
    consumers: ["csharp", "mojo"], provider: "sample:", consumerPackage: "@example/network",
    resources: [{ retire: "io.close", closed: { kind: "Other", code: "EBADF", message: "Closed endpoint" } }]
};

function write(path, text) {
    const file = join(project, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, { flag: "wx" });
}

// Exercise the two conversions in series with a deterministic supplier. Keep
// the class source and the endpoint declaration unique in this direct build.
function prepare() {
    for (const part of ["address", "socket", "options", "values"]) {
        const path = "src/bridge/" + part + ".ts";
        write(path, load(platform, path));
    }
    write("src/io.ts", load(fixture, "io.ts"));
    write("src/network/types.ts", load(platform, "src/network/types.ts"));
    for (const part of ["address", "socket"]) {
        const path = "network/" + part + ".ts";
        write("src/" + path, load(fixture, part + ".ts"));
        const body = load(platform, "consumer/" + path);
        write("consumer/" + path, body);
        write("src/client/" + path, body);
    }
    write("src/client/check.ts", load(fixture, "check.ts"));
    write("src/client/io.ts", 'export { Endpoint } from "../io";');
    write("src/client/network/types.ts", 'export * from "../../network/types";');
    for (const [path, items] of Object.entries(roots)) {
        const module = path.slice(4, -3);
        const destination = settings.readers[module] ?? module;
        write("src/client/" + destination + ".ts", 'export { ' + items.join(", ") + ' } from "../../' + module + '";');
    }
    write("src/client/bridge/values.ts", 'export * from "../../bridge/values";');
    const entries = { ...roots, "src/io.ts": ["close"], "src/client/check.ts": ["check"] };
    write("tsonic.json", JSON.stringify({ targets: { rust: { exports: entries } } }));
}

async function checkPackage(directory) {
    const api = await import(new URL("dist/index.js", host));
    const build = createRequire(new URL("index.mjs", host)).resolve("@tsonic/host/build");
    const { nameAll } = await import(new URL("statements.mjs", pathToFileURL(build)));
    const checked = api.createProject(false);
    api.limitSource(checked, 60, 1000000, 200000, 100);
    api.limitAnalysis(checked, 1000, 3000000, 1000);
    api.limitEvaluation(checked, 100000, 100, 500000);
    const installed = JSON.parse(readFileSync(join(directory, "tsonic.json")));
    const paths = ["io", ...Object.keys(settings.sources), ...installed.internal];
    for (const path of new Set(paths)) {
        const module = path + ".ts";
        const text = readFileSync(join(directory, "src", module));
        api.addModule(checked, "sample", module, text);
        const rules = join(directory, "src", path + ".rules.json");
        if (existsSync(rules)) {
            const table = JSON.parse(readFileSync(rules));
            const rows = Object.entries(table).map(([name, facts]) => ({ name, facts, id: module + "#" + name }));
            nameAll(api, checked, { instance: "sample", module }, text.toString(), rows);
        }
        api.addRoot(checked, "sample", module);
    }
    api.addModule(checked, "sample", "check.ts", load(fixture, "check.ts"));
    api.addRoot(checked, "sample", "check.ts");
    const result = api.checkSource(checked);
    assert(result.program, JSON.stringify(result.diagnostics[0] ?? result.issue ?? result.limit));
}

async function verify() {
    const prepared = prepareLibrary(project, resolve(process.argv[4]), options);
    const messages = execFileSync("cargo", ["build", "--locked", "--offline", "-j", "2", "--message-format=json"],
        { cwd: prepared.project, encoding: "utf8", timeout: 75000 });
    const product = packLibrary(prepared, messages);
    const pkg = JSON.parse(readFileSync(join(project, "package.json")));
    const { symbols } = configuration({ ...options, instance: "project", identity: pkg.name, version: pkg.version });
    const check = symbols.entry(["client", "check", "check"]);
    using image = dlopen(join(product.directory, product.companion), {
        [check]: { return: "uint32", arguments: ["buffer", "uint64"] }
    });
    const reply = Buffer.alloc(24);
    assert.equal(image.functions[check](reply, 24n), 0);
    assert.equal(reply[0], 1);
    await checkPackage(product.directory);
    console.log("Network conversions passed, installed reader modules checked");
}

if (process.argv[2] === "prepare") prepare();
else if (process.argv[2] === "verify") await verify();
else throw Error("Use prepare PROJECT or verify PROJECT DESTINATION");
