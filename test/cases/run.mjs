import { formOf } from "./comparison/forms.mjs";
import { intended, reasonOf } from "./comparison/intended.mjs";
import { judge } from "./comparison/judge.mjs";
import { projectOf, readCases } from "./read.mjs";

const usage = "Usage: node test/cases/run.mjs current [NAME ...] | released PACKAGE [NAME ...]";
const [mode, ...words] = process.argv.slice(2);
if (!["current", "released"].includes(mode) || mode === "released" && words.length === 0) throw new Error(usage);

const old = mode === "released" ? await import("./released.mjs") : null;
const compiler = old === null ? (await import("./current.mjs")).current : await old.released(words.shift());
const results = ["agrees", "differs"];

async function judged(choices) {
    const rows = [];
    let without = 0;
    for (const { name, content } of await readCases(choices)) {
        if (old !== null && !old.comparable(projectOf(content))) without += 1;
        else rows.push({ name, content, ...await judge(compiler, old === null ? content : old.comparableFields(content)) });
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

// Whether 0.2.0 refuses the case for a form that it does not have. What the present compiler finds is what the case expects.
function unread(content, { outcome }) {
    const project = projectOf(content), refused = content.refused?.map(row => ({ ...row, module: row.module ?? project.roots[0] }));
    return outcome?.refused !== undefined && formOf(project.modules, outcome, { refused }) !== null;
}

// A case that the list names must differ in 0.2.0 as the list says, and any other case needs such a form.
function expected({ name, content, result, ...found }) {
    if (mode !== "released" || result === "agrees") return result === (mode === "released" && intended.has(name) ? "differs" : "agrees");
    return reasonOf(intended.get(name), found.failed) !== null || unread(content, found);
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

report(await judged(words));
