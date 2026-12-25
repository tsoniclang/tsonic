import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { catalog, chosen, read } from "./catalog.mjs";
import { formOf } from "../cases/comparison/forms.mjs";
import { entryFor, listedHere } from "./intended.mjs";
import { judge } from "./judge.mjs";
import { released } from "./released.mjs";
import { costTable, counts, growthTable, stageTable } from "./execution/report.mjs";
import { shapeNames, shapeSize } from "./shapes.mjs";
import { results } from "./execution/workers.mjs";

const usage = `Usage: node test/comparisons/run.mjs compare [--list] RELEASED CURRENT [NAME ...]
       node test/comparisons/run.mjs time CURRENT [NAME ...]
       node test/comparisons/run.mjs scale CURRENT [SHAPE ...]`;
const large = 100_000;

function parse([mode, ...words]) {
    const options = { mode, list: false, words: [] };
    while (words.length > 0) {
        const word = words.shift();
        if (word === "--list") options.list = true;
        else if (word.startsWith("--")) throw new Error(usage);
        else options.words.push(word);
    }
    if (!["compare", "time", "scale"].includes(mode) || options.words.length < (mode === "compare" ? 2 : 1)) throw new Error(usage);
    return options;
}

const { mode, list, words } = parse(process.argv.slice(2));
await mkdir(".temp", { recursive: true });
const work = await mkdtemp(resolve(".temp/projects-"));

// The small projects in one process, each large one in its own.
async function compiled(kind, folder, projects, options) {
    const small = [], own = [];
    for (const { name, size } of projects) (size > large ? own : small).push(name);
    const request = { kind, folder: resolve(folder), options, repeat: 1, stages: false, runs: true };
    const found = await results({ ...request, work: join(work, kind) }, small);
    for (const [i, name] of own.entries()) {
        for (const [, row] of await results({ ...request, repeat: 3, work: join(work, kind + "-large-" + i) }, [name])) found.set(name, row);
    }
    return found;
}

async function sized(options, names) {
    const projects = await catalog(options);
    return await Promise.all(chosen([...projects.keys()], names).map(async name => {
        const { modules, observe } = await read(projects, name);
        return { name, observe, size: modules.reduce((sum, { bytes }) => sum + bytes.length, 0) };
    }));
}

async function compare([old, present, ...names]) {
    // A wrong path ends here, and not as a result of every project.
    await released(old);
    const options = { backend: resolve(present), groups: names.map(name => name.split("/")[0]) };
    const projects = await sized(options, names);
    const [was, is] = await Promise.all([compiled("released", old, projects, options), compiled("current", present, projects, options)]);
    const catalogued = await catalog(options);
    const judged = await Promise.all(projects.map(async ({ name, observe }) => {
        const released = was.get(name), current = is.get(name);
        const wrong = observe?.(current);
        if (wrong) return { name, released, current, result: "differ", text: wrong };
        const row = { name, released, current, ...judge(released, current, entryFor(name), !name.startsWith("closures/")) };
        if (row.result !== "differ" || current.failed !== undefined || !released.outcome?.refused) return row;
        const reason = formOf((await read(catalogued, name)).modules, released.outcome, current.outcome);
        return reason === null ? row : { ...row, result: "intended", text: reason };
    }));
    for (const { name, result, text } of judged) {
        if (result === "differ" || result === "not comparable" || result === "agree" && text !== null && listedHere(name)) console.log(result + " " + name + "\n    " + text);
    }
    console.log(counts(judged) + "\n\n" + costTable(judged, list) + "\n\nThe outputs are in " + work);
    const both = judged.some(row => row.released.output !== undefined && row.current.output !== undefined);
    if (!both || judged.some(row => row.result === "differ" || row.result === "not comparable")) process.exitCode = 1;
}

// The largest projects that this compiler accepts now.
async function largest(folder, options) {
    const projects = await sized(options, []);
    const found = await results({ kind: "current", folder: resolve(folder), options, repeat: 1, stages: false, runs: false, work: join(work, "accepted") }, projects.map(row => row.name));
    return [...found.values()].filter(row => row.output !== undefined).sort((a, b) => b.size - a.size).slice(0, 10).map(row => row.name);
}

async function time([folder, ...names]) {
    const options = { backend: resolve(folder), groups: names.map(name => name.split("/")[0]) };
    const selected = names.length === 0 ? await largest(folder, options) : (await sized(options, names)).map(row => row.name);
    const rows = [];
    for (const [i, name] of selected.entries()) {
        const found = await results({ kind: "current", folder: resolve(folder), options, repeat: 5, stages: true, runs: false, work: join(work, "time" + i) }, [name]);
        const row = found.get(name);
        if (row.stages === undefined) console.log(name + ": " + row.failed);
        else rows.push(row);
    }
    if (rows.length > 0) console.log(stageTable(rows));
}

async function scale([folder, ...names]) {
    for (const name of names) if (!shapeNames.includes(name)) throw new Error("No such shape: " + name);
    const series = [];
    for (const name of names.length === 0 ? shapeNames : names) {
        const sizes = [1, 2, 4, 8].map(factor => "shapes/" + name + "/" + shapeSize(name) * factor);
        const found = await results({ kind: "current", folder: resolve(folder), options: { backend: resolve(folder) }, repeat: 3, stages: true, runs: false,
            work: join(work, name) }, sizes);
        series.push({ name: name + " " + shapeSize(name), results: sizes.map(size => found.get(size)) });
    }
    console.log(growthTable(series));
}

await { compare, time, scale }[mode](words);
