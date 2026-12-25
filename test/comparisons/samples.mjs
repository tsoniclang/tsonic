import { readdir, readFile } from "node:fs/promises";
import { projectOfCommand } from "./command.mjs";

const root = new URL("../../", import.meta.url);
const textOf = path => readFile(new URL(path, root), "utf8");
const fence = /^```ts (run|compiles|fails)\b ?([^\n]*)\n([^]*?)^```$/gm;

function client(expression) {
    return `import { readFileSync } from "node:fs";
import { inspect } from "node:util";
const library = { finished: start => new Promise((done, fail) => start().take(({ ok, value }) => ok ? done(value) : fail(value))) };
for (const { module, name } of JSON.parse(readFileSync("out/manifest.json", "utf8")).entries) library[name] = (await import("./out/" + module))[name];
console.log(inspect(await new Function(...Object.keys(library), ${JSON.stringify("return " + expression)})(...Object.values(library)), { depth: 9 }));
`;
}

function sample(mode, rest, code) {
    const names = [...code.matchAll(/^export (?:async )?function\*? ?(\w+)/gm)].map(match => match[1]);
    const words = ["--out", "out", "--library", "main.ts", ...names.flatMap(name => ["--export", name])];
    const files = { "main.ts": code };
    if (mode === "run") files["call.mjs"] = client(rest.split(" = ")[0]);
    return { ...projectOfCommand(words, files), files, runs: mode === "run" ? [{ arguments: ["call.mjs"] }] : [] };
}

async function example() {
    const files = { "main.ts": await textOf("docs/examples/main.ts"), "tick.ts": await textOf("docs/examples/tick.ts") };
    return { ...projectOfCommand(["--out", "out", "--app", "main.ts", "tick.ts"], files), files, runs: [{ arguments: ["out/start.mjs"] }] };
}

// The samples of the handbook by chapter and position, and the program of docs/examples.
export async function samples() {
    const projects = new Map([["handbook/example", example]]);
    for (const chapter of (await readdir(new URL("docs/handbook/", root), { recursive: true })).filter(name => name.endsWith(".md")).sort()) {
        const found = [...(await textOf("docs/handbook/" + chapter)).matchAll(fence)];
        for (const [i, [, mode, rest, code]] of found.entries()) {
            projects.set("handbook/" + chapter.slice(0, -3).replaceAll("\\", "/") + "/" + (i + 1), () => sample(mode, rest, code));
        }
    }
    return projects;
}
