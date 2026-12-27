import { mkdir, mkdtemp } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { caseNames, readCase, selected, writeCase } from "./cases.mjs";
import { complaints } from "./difference.mjs";
import { intended } from "./intended.mjs";
import { outcome } from "./outcome.mjs";
import { translated } from "./translate.mjs";

const words = process.argv.slice(2);
const exact = words[0] === "--exact";
const [mode, command, ...choices] = exact ? words.slice(1) : words;
if (mode !== "compare" && (mode !== "record" || exact) || !command) {
    throw new Error("Usage: node test/replay/run.mjs [--exact] compare COMMAND [CASE ...] | record COMMAND [CASE ...]");
}

await mkdir(".temp", { recursive: true });
const work = await mkdtemp(resolve(".temp/replay-"));
const names = await caseNames(), chosen = selected(names, choices);
const rows = new Map(exact ? [] : intended.map(row => [row.name, row]));
for (const name of rows.keys()) if (!names.includes(name)) throw new Error("A row for a case that does not exist: " + name);

const reports = new Map();
async function handle(name) {
    // The released compiler gets a case as it was recorded.
    const known = await readCase(name), content = exact || mode === "record" ? known : translated(known);
    const found = await outcome(content, resolve(command), join(work, name), exact || mode === "record");
    if (mode === "record") await writeCase(name, { ...content, recorded: found });
    else reports.set(name, complaints(content.recorded, found, rows.get(name)));
}

const waiting = [...chosen];
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
    while (waiting.length > 0) await handle(waiting.shift());
}));

if (mode === "record") console.log(chosen.length + " cases recorded");
else {
    const different = chosen.filter(name => reports.get(name).length > 0);
    for (const name of different) for (const text of reports.get(name)) console.log(name + " " + text);
    console.log(chosen.length + " cases, " + different.length + " with an unexpected outcome, in " + work);
    if (different.length > 0) process.exitCode = 1;
}
