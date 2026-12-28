import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { configuration } from "../scripts/configuration.mjs";
import { prepareLibrary, packLibrary } from "../scripts/author.mjs";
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
    cargo(author, "generate-lockfile", "--offline");
    for (const file of project.files) write(file.path, file.text);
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
const settings = { ...options, systems };
const folder = join(scratch, "prepared");
const library = prepareLibrary(author, folder, settings);
assert.throws(() => prepareLibrary(author, folder, settings), /EEXIST/);
assert.deepEqual(readFileSync(supplier), before);
assert.deepEqual(readFileSync(library.entry).subarray(0, 10), readFileSync(join(author, "out/rust/lib.rs")).subarray(0, 10));
const messages = cargo(library.project, "build", "--locked", "--offline", "-j", "2", "--message-format=json");
assert.throws(() => packLibrary(library, ""), /one completed build/);
assert.throws(() => packLibrary(library, messages + messages), /one completed build/);
const product = packLibrary(library, messages);
const image = join(product.directory, product.companion);
checkItems(image, configuration(settings).symbols, graph);
await checkCredits(image, settings);
assert.deepEqual(readFileSync(supplier), before);
console.log("Checked outside package", product.directory);
