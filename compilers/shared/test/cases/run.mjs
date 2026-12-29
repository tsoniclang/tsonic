import { current } from "./current.mjs";
import { judge } from "./comparison/judge.mjs";
import { readCases } from "./read.mjs";

const [mode, ...words] = process.argv.slice(2);
if (mode !== "current") {
    throw new Error("Usage: node test/cases/run.mjs current [NAME ...]");
}
const results = ["agrees", "differs"];

async function judged(choices) {
    const rows = [];
    for (const { name, content } of await readCases(choices)) {
        rows.push({ name, content, ...(await judge(current, content)) });
    }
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
    return [["group", ...results], ...lines]
        .map(([group, ...cells]) => group.padEnd(14) + cells.map(cell => String(cell).padStart(16)).join(""))
        .join("\n");
}

function report(rows) {
    const wrong = rows.filter(row => row.result !== "agrees");
    for (const { name, differences } of wrong) {
        for (const text of differences) {
            console.log(name + " " + text);
        }
    }
    const calls = rows.filter(row => row.content.calls !== undefined);
    console.log(table(rows));
    console.log("calls: " + calls.filter(row => row.called).length + " of " + calls.length + " cases ran");
    if (wrong.length > 0) {
        process.exitCode = 1;
    }
}

report(await judged(words));
