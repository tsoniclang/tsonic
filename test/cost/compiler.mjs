// Measures two compilers on the source of this compiler: 0.2.0, and a folder that this compiler wrote for itself. Each
// sample is a process of its own, and the compilers take turns.
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCompiler } from "../../scripts/load-compiler.mjs";
import { write } from "../../scripts/project.mjs";

const backend = fileURLToPath(new URL("../..", import.meta.url));
// The frontend keeps the project and the adapters for both compilers.
const load = name => import(new URL("../test/comparisons/" + name, import.meta.resolve("@tsonic/host/build")));
const kinds = ["released", "rebuilt"];

async function compiler(kind, folder) {
    if (kind === "released") return (await load("released.mjs")).released(folder);
    const { adapted } = await load("current.mjs");
    return adapted(await loadCompiler(folder), write);
}

// The sample of one process. Its time begins when the process begins.
async function sample(kind, folder, destination) {
    const { check, prepare, accepted, emit } = await compiler(kind, folder), { catalog, read } = await load("catalog.mjs");
    const project = await read(await catalog({ backend }), "compilers/backend", kind), input = prepare(project);
    const begin = performance.now(), checked = check(input), middle = performance.now();
    if (!accepted(checked)) throw new Error("The source is not accepted");
    const output = emit(checked, project), end = performance.now();
    if (output.refused !== undefined) throw new Error(output.message);
    await output.publish(destination);
    return { check: middle - begin, emit: end - middle, total: performance.now(), peak: process.resourceUsage().maxRSS / 1024 };
}

function measured(kind, folder, destination) {
    const { status, stdout, stderr } = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "sample", kind, folder, destination], { encoding: "utf8" });
    if (status !== 0) throw new Error(stderr);
    return JSON.parse(stdout.trim().split("\n").at(-1));
}

function summary(samples, key) {
    const values = samples.map(row => row[key]).sort((a, b) => a - b);
    return [values[values.length >> 1], values[0], values.at(-1)].map(value => Math.round(value));
}

const [mode, ...words] = process.argv.slice(2);
if (mode === "sample") console.log(JSON.stringify(await sample(...words)));
else {
    const folders = [mode, words[0]], rounds = Number(words[1] ?? 9);
    if (words.length === 0 || words.length > 2 || !Number.isInteger(rounds) || rounds < 1) {
        throw new Error("Usage: node test/cost/compiler.mjs RELEASED REBUILT [ROUNDS]");
    }
    await mkdir(".temp", { recursive: true });
    const work = await mkdtemp(resolve(".temp/compiler-")), samples = { released: [], rebuilt: [] };
    for (let round = 0; round < rounds; round += 1) {
        for (const turn of [round % 2, 1 - round % 2]) {
            samples[kinds[turn]].push(measured(kinds[turn], resolve(folders[turn]), join(work, kinds[turn] + round)));
        }
    }
    for (const kind of kinds) {
        for (const key of ["check", "emit", "total", "peak"]) {
            const [median, least, most] = summary(samples[kind], key);
            console.log(kind.padEnd(10) + key.padEnd(7) + median + " [" + least + "–" + most + "] " + (key === "peak" ? "MB" : "ms"));
        }
    }
}
