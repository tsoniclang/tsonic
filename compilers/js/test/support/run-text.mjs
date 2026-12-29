import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { engine } from "./generated.mjs";

// The program that a target also examines for its output, native calls or object identity.
const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { readFileOfCases, projectOf } = await import(new URL("read.mjs", cases));

export async function examples(file) {
    const rows = await readFileOfCases(new URL("corpus/", cases), file);
    return Object.fromEntries(
        rows.map(({ content }) => {
            const project = projectOf(content),
                { modules } = project;
            return [content.name, { project, source: modules[0].text, other: modules[1]?.text, calls: content.calls }];
        }),
    );
}

// Inspect the actual native function, including exceptions, host objects and the worker protocol.
export async function native({ project }, names) {
    const { program, outcome } = engine.prepare(project);
    if (!program) {
        throw new Error(JSON.stringify(outcome));
    }
    const built = await engine.emit(
        project,
        names.map(call => ({ call })),
        program,
    );
    if (built.failed !== undefined) {
        throw new Error(built.failed);
    }
    const functions = {};
    for (const { name, module } of built.exports) {
        functions[name] = (await import(pathToFileURL(join(built.folder, module))))[name];
    }
    return functions;
}

// Library fixtures are authored TypeScript. Keep the emitting test on that same input.
export function contract(name) {
    return readFileSync(new URL("../../../../libs/test/contracts/language/" + name + ".ts", import.meta.url), "utf8");
}
