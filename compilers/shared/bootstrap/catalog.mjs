// Build the single independent Tsonic source before assembling its consumers.
// It has no imports or platform providers of its own.
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { unpack } from "./archive.mjs";
import { loadCompiler } from "./load.mjs";

let own;

// A caller without a compiler shares one that is unpacked at the first request.
export function catalog(api, temp) {
    if (api) {
        return read(api, temp);
    }
    own ??= (async () => {
        const parent = resolve(".temp");
        return read(await loadCompiler(await unpack(parent)), parent);
    })();
    return own;
}

async function read(api, temp) {
    const source = "platform/catalog.ts";
    const bytes = await readFile(new URL("../src/" + source, import.meta.url));
    const key = api.moduleKey("@tsonic/host", source);
    const limits = api.projectLimits(1, 65536, 20000, 20, 64, 2000000, 1000, 100000, 64, 65536);
    const input = api.source(key, source, bytes, null);
    const result = api.checkSource(api.library([key], [input], [], limits, false));
    if (api.outcomeKind(result) !== "Accepted") {
        const reason =
            api.outcomeKind(result) === "Rejected"
                ? api.diagnosticCode(result, 0) + " at " + api.diagnosticStart(result, 0)
                : api.outcomeKind(result);
        throw Error(source + " " + reason);
    }
    const program = api.checkedProgram(result);
    const entries = [];
    for (let i = 0; i < api.entryCount(result); i++) {
        const entry = api.publicEntry(program, i, 0);
        if (entry !== null) {
            entries.push(entry);
        }
    }
    const output = api.emitJavaScript(program, api.nodeOptions(entries, [], []));
    if (output.diagnostic !== null) {
        throw Error(output.diagnostic.message);
    }
    const { project } = output;
    if (
        project.files.length !== 1 ||
        project.bindings.length ||
        project.exports.length !== 1 ||
        project.exports[0].name !== "platform"
    ) {
        throw Error("Expected standalone platform catalog");
    }
    const directory = await mkdtemp(join(temp, "catalog-"));
    const path = join(directory, "catalog.mjs");
    await writeFile(path, project.files[0].text, { flag: "wx" });
    return (await import(pathToFileURL(path))).platform;
}
