// The examples that must be refused, checked one after the other by one process.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { install, standard } from "./packages.mjs";
import { run } from "./process.mjs";
import { writeShared } from "./tree.mjs";

const worker = fileURLToPath(new URL("refusals.mjs", import.meta.url));

// The codes of a report, and the text that a page shows. A project with several files names the file of each line.
export function described(example, output) {
    const codes = [],
        shown = [];
    for (const line of output.split("\n")) {
        const found = /^(\S+\.ts):(\d+):(\d+) (\w+) (.*)$/.exec(line);
        if (!found) {
            continue;
        }
        const [, path, row, column, code, message] = found;
        const file = "src/" + path.replace(`src/${example.folder}/`, "");
        const text = example.sources.get(file)?.code.split("\n")[row - 1];
        if (text === undefined) {
            throw new Error("Unknown diagnostic source " + line);
        }
        const start = text.length - text.trimStart().length;
        codes.push(code);
        if (example.sources.size > 1) {
            shown.push(file.slice(4) + ":" + row);
        }
        shown.push(text.trim(), " ".repeat(Math.max(0, column - 1 - start)) + "^ " + code + " " + message);
    }
    return { codes: codes.join(" "), text: shown.join("\n") + "\n" };
}

function caseOf({ number, folder, file, expects }, name) {
    const source = "src/" + folder;
    const main = expects.entry ? { main: `${source}/${file.slice(4)}` } : {};
    return { number, settings: { ...main, source, targets: [name], ...standard } };
}

function compare(example, { status, text }, { missing, fail }) {
    const said = described(example, text);
    // The import of a library that is not made for this target.
    const wanted = missing.get(example);
    const right = wanted === undefined ? said.codes === example.expects.codes : said.codes.startsWith("LINK07");
    if (status !== 1 || !right) {
        const expected = wanted === undefined ? example.expects.codes : `LINK07 for ${wanted}`;
        fail(example, `Expected ${expected}\n${text || "No finding\n"}`);
    } else if (wanted === undefined) {
        example.part.errors = said.text;
    }
}

export function writeRefused(project, examples) {
    examples.forEach(example => writeShared(project, example));
}

export async function checkRefused(project, examples, context) {
    const { name, target, command, libraries, fail } = context;
    install(project, libraries, target.wrapper);
    await target.setup(project, "out/" + name, libraries);
    const results = join(project, "results.jsonl");
    let left = examples;
    while (left.length) {
        writeFileSync(join(project, "cases.json"), JSON.stringify(left.map(example => caseOf(example, name))));
        writeFileSync(results, "");
        const words = [...command.slice(0, -1), worker, command.at(-1), "cases.json", "results.jsonl"];
        const ran = await run(project, words, { minutes: 20 });
        const rows = readFileSync(results, "utf8").split("\n").filter(Boolean);
        rows.forEach((row, i) => {
            try {
                compare(left[i], JSON.parse(row), context);
            } catch (error) {
                fail(left[i], error.message);
            }
        });
        if (rows.length < left.length) {
            fail(left[rows.length], `The compiler ended with ${ran.status}.\n${ran.text.slice(-2000)}`);
        }
        left = left.slice(rows.length + 1);
    }
}
