import { mkdir, mkdtemp } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { installCommand } from "../support/project.mjs";
import { caseNames, readCase, selected } from "./cases.mjs";
import { complaints } from "./difference.mjs";
import { outcome } from "./outcome.mjs";

export async function compare(command, choices = []) {
    const chosen = selected(await caseNames(), choices);
    await mkdir(".temp", { recursive: true });
    const work = await mkdtemp(resolve(".temp/replay-"));
    installCommand(work);
    const waiting = [...chosen],
        reports = new Map();
    async function check() {
        while (waiting.length > 0) {
            const name = waiting.shift(),
                content = await readCase(name);
            const found = await outcome(content, resolve(command), join(work, name));
            const differences = complaints(content.expected, found);
            if (differences.length > 0) {
                reports.set(name, differences);
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(2, availableParallelism()) }, check));
    const issues = chosen.flatMap(name => (reports.get(name) ?? []).map(text => name + " " + text));
    return { issues, summary: chosen.length + " cases, " + reports.size + " with an unexpected outcome, in " + work };
}

if (import.meta.main) {
    const [mode, command, ...choices] = process.argv.slice(2);
    if (mode !== "compare" || !command) {
        throw new Error("Usage: node test/programs/run.mjs compare COMMAND [CASE ...]");
    }
    const { issues, summary } = await compare(command, choices);
    for (const issue of issues) {
        console.log(issue);
    }
    console.log(summary);
    if (issues.length > 0) {
        process.exitCode = 1;
    }
}
