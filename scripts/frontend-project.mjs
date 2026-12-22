// Export source inputs for a consumer that has only the public checker package.
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EvaluationLimits, ProjectLimits } from "@tsonic/host";
import { isLeft, takeLeft, takeRight } from "../dist/platform/choice.js";
import { readFrontend } from "../dist/project/node.js";

function parameter(p) {
    return {
        normalWrite: p.normalWrite(), failureWrite: p.failureWrite(), retained: p.retained(),
        callback: p.callback(), condition: p.condition(), obligation: p.obligation()
    };
}

function operation(op) {
    return {
        start: op.start(), parameters: op.parameters().map(parameter), failure: op.failure(),
        affinity: op.affinity(), reentrant: op.reentrant(), obligation: op.obligation()
    };
}

if (process.argv.length !== 3) throw new Error("Usage: node scripts/frontend-project.mjs NEW_DIRECTORY");
const here = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(process.argv[2]);
const limits = new ProjectLimits(4096, 67108864, 4000000, 200, 512, 500000000, 100000,
    new EvaluationLimits(10000000, 256, 33554432));
const result = readFrontend("@tsonic/host", join(here, "src"), limits);
if (!isLeft(result)) {
    const error = takeRight(result);
    throw new Error(error.code() + " reading " + error.path());
}
const project = takeLeft(result);
await mkdir(output);
const sources = [];
const modules = [];
for (const input of project.inputs()) {
    const source = input.key().module();
    const file = join(output, "src", source);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, input.utf8(), { flag: "wx" });
    sources.push(source);
    const contract = input.external();
    if (contract !== null) {
        modules.push({ source, revision: contract.revision(), text: contract.text(), operations: contract.operations().map(operation) });
    }
}

// Only host primitives with a closed dependency graph. The consumer owns
// the target calling convention and its concrete storage for mutable rows.
const platform = join(output, "platform");
await mkdir(platform);
await writeFile(join(platform, "package.json"), '{"type":"module"}\n');
for (const name of ["bits", "choice", "core", "identity", "ieee", "input", "names", "private", "strings", "unicode", "wide", "words"]) {
    await copyFile(join(here, "dist", "platform", name + ".js"), join(platform, name + ".js"));
}
const manifest = { packageInstance: "@tsonic/host", prelude: project.prelude(), sources,
    roots: project.root().keys().map(key => key.module()), modules };
await writeFile(join(output, "project.json"), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
