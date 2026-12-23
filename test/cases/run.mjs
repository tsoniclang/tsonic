import { readFile, writeFile } from "node:fs/promises";
import { intended } from "./intended.mjs";
import { judge } from "./judge.mjs";
import { projectOf, readCases } from "./read.mjs";

const usage = "Usage: node test/cases/run.mjs current [NAME ...] | released PACKAGE [NAME ...] | agree";
const agreed = new URL("agreed.txt", import.meta.url);
const [mode, ...words] = process.argv.slice(2);
if (!["current", "released", "agree"].includes(mode) || mode === "released" && words.length === 0 || mode === "agree" && words.length > 0) {
    throw new Error(usage);
}

const old = mode === "released" ? await import("./released.mjs") : null;
const compiler = old === null ? (await import("./current.mjs")).current : await old.released(words.shift());
const results = ["agrees", "differs"];

async function judged(choices) {
    const rows = [];
    let without = 0;
    for (const { name, content } of await readCases(choices)) {
        if (old !== null && !old.comparable(projectOf(content))) without += 1;
        else rows.push({ name, content, ...await judge(compiler, content) });
    }
    if (old !== null) console.log(without + " cases without a reference: 0.2.0 does not have their syntax");
    return rows;
}

function table(rows) {
    const groups = new Map();
    for (const { name, result } of rows) {
        const group = name.slice(0, name.indexOf("/"));
        const counts = groups.get(group) ?? new Map(results.map(kind => [kind, 0]));
        counts.set(result, counts.get(result) + 1);
        groups.set(group, counts);
    }
    const lines = [...groups].map(([group, counts]) => [group, ...counts.values()]);
    lines.push(["all", ...results.map(kind => rows.filter(row => row.result === kind).length)]);
    return [["group", ...results], ...lines].map(([group, ...cells]) => group.padEnd(14) + cells.map(cell => String(cell).padStart(16)).join("")).join("\n");
}

// A case that the list names must differ in 0.2.0, and no other case may.
function expected({ name, result }) {
    return (result === "differs") === (mode === "released" && intended.has(name));
}

function report(rows) {
    const wrong = rows.filter(row => !expected(row));
    for (const { name, result } of wrong) if (result === "agrees") console.log(name + " agrees and is still in intended.mjs");
    for (const { name, differences } of wrong) for (const text of differences) console.log(name + " " + text);
    const calls = rows.filter(row => row.content.calls !== undefined);
    console.log(table(rows));
    console.log("calls: " + calls.filter(row => row.called).length + " of " + calls.length + " cases ran");
    if (wrong.length > 0) process.exitCode = 1;
}

async function agree() {
    const before = (await readFile(agreed, "utf8")).split("\n").filter(Boolean);
    const now = new Set((await judged([])).filter(row => row.result === "agrees").map(row => row.name));
    const lost = before.filter(name => !now.has(name));
    for (const name of lost) console.log(name + " no longer agrees");
    if (lost.length > 0) process.exitCode = 1;
    else {
        await writeFile(agreed, [...now].sort().join("\n") + "\n");
        console.log((now.size - before.length) + " new names, " + now.size + " in all");
    }
}

if (mode === "agree") await agree();
else report(await judged(words));
