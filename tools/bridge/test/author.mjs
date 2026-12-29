import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { configuration } from "../scripts/configuration.mjs";
import { prepareLibrary, packLibrary, stageCommand, stageSystem } from "../index.mjs";
import { settings as authorSettings } from "../examples/outside/build.mjs";
import { command, graph, options, project } from "./checked.mjs";
import { checkItems } from "./items.mjs";
import { checkCredits } from "./credits.mjs";

function cargo(directory, ...args) {
    return execFileSync("cargo", args, { cwd: directory, encoding: "utf8", timeout: 75000 });
}

function stageExample(author, runtime) {
    const write = (path, data) => {
        const file = join(author, "out/rust", path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, data, { flag: "wx" });
    };
    cpSync(new URL("../examples/outside/", import.meta.url), author, { recursive: true });
    cpSync(runtime, join(author, "node_modules/@tsonic/rust/runtime"), { recursive: true });
    const platform = new URL("../../../libs/platform/rust/", import.meta.url);
    const crate = join(author, "node_modules/@tsonic/platform-rust");
    cpSync(new URL("src/native/", platform), join(crate, "src/native"), { recursive: true });
    const manifest = readFileSync(new URL("Cargo.toml", platform), "utf8");
    writeFileSync(
        join(crate, "Cargo.toml"),
        manifest.replace('"node_modules/@tsonic/rust/runtime"', '"../rust/runtime"'),
    );
    cargo(author, "generate-lockfile", "--offline");
    for (const file of project.files) {
        write(file.path, file.text);
    }
    write("manifest.json", JSON.stringify(command));
    write("host-graph.json", JSON.stringify(graph));
}

const scratch = mkdtempSync(join(tmpdir(), "outside-"));
const author = join(scratch, "producer");
const runtime = resolve(process.argv[2]);
const supplier = join(author, "node_modules/@tsonic/rust/runtime/fault.rs");
stageExample(author, runtime);
const before = readFileSync(supplier);
const systems = [process.platform === "darwin" ? "macos" : "linux"];
const settings = authorSettings(systems);
const folder = join(scratch, "prepared");
await stageCommand(async (destination, reader) => {
    assert.equal(destination, folder);
    assert.equal(readFileSync(reader, "utf8"), readFileSync(new URL("../src/index.ts", import.meta.url), "utf8"));
}, folder);
const reject = (change, reason) =>
    assert.throws(() => prepareLibrary(author, folder, { ...settings, ...change }), reason);
for (const key of ["identity", "version", "instance", "exports", "development"]) {
    reject({ [key]: "other" }, /Unknown library/);
}
for (const provider of [":", "one:two:", "one/:", "a b:", "test"]) {
    reject({ provider }, /Invalid provider/);
}
reject({ systems: systems.concat(systems) }, /Repeated/);
reject({ consumers: ["csharp", "csharp"] }, /Repeated/);
reject({ resources: [...settings.resources, ...settings.resources] }, /one nominal retirement/);
reject({ resources: [{ ...settings.resources[0], guess: true }] }, /Unknown resource/);
reject({ sources: [] }, /sources by module/);
reject({ readers: [] }, /readers by module/);
reject({ readers: { ranges: "../out" } }, /invalid module path/);
reject({ readers: { missing: "helper" } }, /Unknown reader module/);
reject({ readers: { ranges: "items" } }, /Conflicting consumer module/);
reject({ readers: { ranges: "direct/records" } }, /Unknown internal module/);
reject({ sources: { x: "src/missing.ts" } }, /ENOENT/);
reject({ sources: { x: "../other.ts" } }, /Invalid staging path/);
reject({ sources: { x: "src/interval.mojo.ts" } }, /shared Tsonic source/);
reject({ sources: { "../x": "src/interval.ts" } }, /invalid module path/);
reject({ sources: { ...settings.sources, x: "src/interval.ts" } }, /Repeated consumer source/);
for (const name of ["items", "ITEMS", "INTERVAL"]) {
    reject({ sources: { ...settings.sources, [name]: "src/items.ts" } }, /Conflicting consumer module/);
}
reject({ internal: ["ranges", "ranges"] }, /distinct internal/);
reject({ internal: ["missing"] }, /Unknown internal/);
reject({ internal: ["wire/reader"] }, /Unknown internal/);
const library = prepareLibrary(author, folder, settings);
assert(Object.isFrozen(library));
assert.deepEqual(readFileSync(join(library.project, "node_modules/@tsonic/rust/runtime/fault.rs")), before);
assert.throws(() => stageSystem({ ...library }, ""), /original prepared/);
assert.throws(() => packLibrary(library, "", { missing: folder }), /Unknown system/);
assert.throws(() => prepareLibrary(author, folder, settings), /EEXIST/);
assert.deepEqual(readFileSync(supplier), before);
const original = readFileSync(join(author, "out/rust/lib.rs"), "utf8");
assert.equal(
    readFileSync(join(library.project, "out/rust/lib.rs"), "utf8"),
    original + '\n#[path = "bridge/host.rs"] mod ts0_bridge;\n',
);
const messages = cargo(library.project, "build", "--locked", "--offline", "-j", "2", "--message-format=json");
assert.throws(() => packLibrary(library, ""), /one completed build/);
assert.throws(() => packLibrary(library, messages + messages), /one completed build/);
const product = packLibrary(library, messages);
for (const [name, file] of Object.entries(settings.sources)) {
    assert.deepEqual(readFileSync(join(product.directory, "src", name + ".ts")), readFileSync(join(author, file)));
}
const consumer = JSON.parse(readFileSync(join(product.directory, "tsonic.json")));
assert(consumer.internal.includes("ranges") && consumer.internal.includes("interval"));
assert(!consumer.internal.includes("intervals"));
const image = join(product.directory, product.companion);
checkItems(image, configuration(options).symbols, graph);
await checkCredits(image, options);
assert.deepEqual(readFileSync(supplier), before);
console.log("Checked outside package", product.directory);
