import { readFile } from "node:fs/promises";
import { projectOf } from "../../../compilers/shared/test/cases/read.mjs";

const root = new URL("../../../", import.meta.url);
const textOf = path => readFile(new URL(path, root), "utf8");

async function example() {
    const modules = await Promise.all(
        ["main.ts", "tick.ts"].map(async module => ({
            instance: "app",
            module,
            text: await textOf("docs/examples/" + module),
        })),
    );
    const project = projectOf({ modules, roots: [["app", "main.ts"]] });
    return {
        ...project,
        exports: [],
        worker: false,
        providers: [],
        files: {},
        runs: [{ arguments: ["out/start.mjs"] }],
    };
}

export function samples() {
    return new Map([["examples/main", example]]);
}
