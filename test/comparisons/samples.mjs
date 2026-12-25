import { readFile } from "node:fs/promises";
import { projectOfCommand } from "./command.mjs";

const root = new URL("../../", import.meta.url);
const textOf = path => readFile(new URL(path, root), "utf8");

async function example() {
    const files = { "main.ts": await textOf("docs/examples/main.ts"), "tick.ts": await textOf("docs/examples/tick.ts") };
    return { ...projectOfCommand(["--out", "out", "--app", "main.ts", "tick.ts"], files), files, runs: [{ arguments: ["out/start.mjs"] }] };
}

export function samples() {
    return new Map([["examples/main", example]]);
}
