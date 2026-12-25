// Compiles the projects of a request with one compiler and runs their output. Each result is a line of JSON.
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { catalog, read } from "../catalog.mjs";
import { current } from "../current.mjs";
import { measured, runAll } from "./output.mjs";
import { sampled } from "./profile.mjs";
import { comparable } from "../../cases/released.mjs";
import { released } from "../released.mjs";

const { kind, folder, work, options, names, repeat, stages, runs } = JSON.parse(await readFile(process.argv[2], "utf8"));
// Standard output belongs to the results. The command of 0.2.0 prints what it writes.
console.log = () => {};
const compiler = kind === "released" ? await released(folder) : await current(folder);
const projects = await catalog(options);

function timed(times, phase, run) {
    const start = performance.now(), value = run(), time = performance.now() - start;
    times[phase] = Math.min(times[phase] ?? Infinity, time);
    return value;
}

const failure = error => ({ failed: error instanceof Error ? error.stack.split("\n").slice(0, 3).join(" ") : String(error) });

async function compile(project, times) {
    const input = compiler.prepare(project);
    const result = timed(times, "check", () => compiler.check(input));
    if (!compiler.accepted(result)) return { outcome: compiler.outcome(result, project) };
    const outcome = project.observe === undefined ? { accepted: true } : compiler.outcome(result, project);
    return { outcome, output: timed(times, "emit", () => compiler.emit(result, project)) };
}

async function handle(name) {
    const found = await read(projects, name), times = {};
    // A project can have another form for 0.2.0.
    const project = kind === "released" ? found.released ?? found : found;
    if (kind === "released" && project === found && !comparable(project)) return { name, unknown: true };
    const row = { name, size: project.modules.reduce((sum, module) => sum + module.bytes.length, 0), times };
    let made;
    try {
        for (let i = 0; i < repeat; i += 1) {
            if (stages) {
                const { value, stages: found } = await sampled(folder, () => compile(project, times));
                made = value;
                row.stages = row.stages === undefined ? found : Object.fromEntries(Object.entries(found).map(([stage, time]) => [stage, Math.min(time, row.stages[stage] ?? time)]));
            } else made = await compile(project, times);
        }
    } catch (error) {
        return { ...row, ...failure(error) };
    }
    row.outcome = made.outcome;
    if (made.output === undefined) return row;
    const { refused, message, exports, publish } = made.output;
    if (refused !== undefined) return { ...row, refused, message };
    const place = join(work, name.replaceAll(":", "/"));
    await mkdir(place, { recursive: true });
    await publish(join(place, "out"));
    row.output = await measured(join(place, "out"));
    row.exports = exports.map(({ name: exported, parameters, result }) => ({ name: exported, parameters, result }));
    if (runs) row.runs = await runAll(place, project);
    return row;
}

for (const name of names) process.stdout.write(JSON.stringify(await handle(name).catch(error => ({ name, failed: error.stack }))) + "\n");
