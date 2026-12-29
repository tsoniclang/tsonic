// Each process measures one build on the current compiler project.
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCompiler } from "../../build/load-compiler.mjs";
import * as project from "../../build/project.mjs";

const backend = fileURLToPath(new URL("../..", import.meta.url));
// The frontend keeps the project and one adapter used by both builds.
const load = name =>
    import(new URL("../../../tests/programs/comparisons/" + name, import.meta.resolve("@tsonic/host/build")));
const kinds = ["first", "second"];

async function compiler(folder) {
    const { adapted } = await load("current.mjs");
    return adapted(await loadCompiler(folder), project.write, project);
}

// The sample of one process. Its time begins when the process begins.
async function sample(folder, destination) {
    const { check, prepare, accepted, emit, outcome } = await compiler(folder),
        { catalog, read } = await load("catalog.mjs");
    const source = await read(await catalog({ backend }), "compilers/backend"),
        input = prepare(source);
    const begin = performance.now(),
        checked = check(input),
        middle = performance.now();
    if (!accepted(checked)) {
        throw new Error(JSON.stringify(outcome(checked)));
    }
    const output = emit(checked, source),
        end = performance.now();
    if (output.refused !== undefined) {
        throw new Error(output.message);
    }
    await output.publish(destination);
    return {
        check: middle - begin,
        emit: end - middle,
        total: performance.now(),
        peak: process.resourceUsage().maxRSS / 1024,
    };
}

function measured(folder, destination) {
    const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [fileURLToPath(import.meta.url), "sample", folder, destination],
        { encoding: "utf8" },
    );
    if (status !== 0) {
        throw new Error(stderr);
    }
    return JSON.parse(stdout.trim().split("\n").at(-1));
}

export function summary(samples, key) {
    const values = samples.map(row => row[key]).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    const median = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    return [median, values[0], values.at(-1)].map(value => Math.round(value));
}

if (import.meta.main) {
    await main(process.argv.slice(2));
}

async function main([mode, ...words]) {
    if (mode === "sample") {
        console.log(JSON.stringify(await sample(...words)));
        return;
    }
    const folders = [mode, words[0]],
        rounds = Number(words[1] ?? 9);
    if (words.length === 0 || words.length > 2 || !Number.isInteger(rounds) || rounds < 1) {
        throw new Error("Usage: node test/cost/compiler.mjs FIRST SECOND [ROUNDS]");
    }
    await mkdir(".temp", { recursive: true });
    const work = await mkdtemp(resolve(".temp/compiler-")),
        samples = { first: [], second: [] };
    for (let round = 0; round < rounds; round += 1) {
        for (const turn of [round % 2, 1 - (round % 2)]) {
            samples[kinds[turn]].push(measured(resolve(folders[turn]), join(work, kinds[turn] + round)));
        }
    }
    for (const kind of kinds) {
        for (const key of ["check", "emit", "total", "peak"]) {
            const [median, least, most] = summary(samples[kind], key);
            console.log(
                kind.padEnd(10) +
                    key.padEnd(7) +
                    median +
                    " [" +
                    least +
                    "–" +
                    most +
                    "] " +
                    (key === "peak" ? "MB" : "ms"),
            );
        }
    }
}
