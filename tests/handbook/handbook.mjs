// node tests/handbook/handbook.mjs [--target=js|mojo|csharp|rust] [--extract] [--write] [PAGE_OR_FOLDER...]
// Checks the examples of the handbook for one target. tests/TESTING.md describes the steps and the folders.
import { mkdirSync, mkdtempSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { checkAccepted, writeAccepted } from "./accepted.mjs";
import { librariesFor, root, unavailable } from "./packages.mjs";
import { printedErrors, readPage } from "./pages.mjs";
import { checkProjects, writeProjects } from "./projects.mjs";
import { checkRefused, writeRefused } from "./refused.mjs";
import { targets } from "./targets.mjs";
import { placed, writeList } from "./tree.mjs";

const book = join(root, "docs/handbook");

function wordsOf(args) {
    const words = { name: "js", extract: false, write: false, inputs: [] };
    for (const word of args) {
        if (word.startsWith("--target=")) {
            words.name = word.slice(9);
        } else if (word === "--extract" || word === "--write") {
            words[word.slice(2)] = true;
        } else if (word.startsWith("--")) {
            throw new Error("Unknown option " + word);
        } else {
            words.inputs.push(resolve(word));
        }
    }
    if (!Object.hasOwn(targets, words.name)) {
        throw new Error("Expected --target= followed by " + Object.keys(targets).join(", "));
    }
    if (words.write && words.name !== "js") {
        throw new Error("All targets share the printed diagnostics. Use --write with --target=js.");
    }
    return words;
}

function pagesIn(input) {
    if (!statSync(input).isDirectory()) {
        return [input];
    }
    const names = readdirSync(input, { recursive: true }).filter(name => name.endsWith(".md"));
    if (!names.length) {
        throw new Error("No handbook pages in " + input);
    }
    return names.sort().map(name => join(input, name));
}

// The command under test as the words that start it.
function commandOf({ command: variable }) {
    const path = process.env[variable];
    if (!path?.endsWith(".mjs")) {
        throw new Error(`Set ${variable} to the start.mjs of a command compiled for Node.`);
    }
    return [process.execPath, "--max-old-space-size=6000", resolve(path)];
}

const { name, extract, write, inputs } = wordsOf(process.argv.slice(2));
const target = targets[name];
const command = extract ? null : commandOf(target);
const failures = [];
const problem = (page, line, message) => failures.push(`${page}:${line}\n${message}`);
const fail = (example, message) =>
    example === null ? failures.push(message) : problem(example.page, example.line, message);

const pages = (inputs.length ? inputs : [book]).flatMap(pagesIn).map(path => {
    const inside = relative(book, path);
    const page = inside.startsWith("..") ? basename(path) : inside;
    return readPage(path, page, (line, message) => problem(page, line, message));
});
const all = pages.flatMap(({ groups }) => groups);
const examples = all.flatMap(group => group.get(name) ?? []);
placed(examples);

const libraries = librariesFor(name);
const missing = new Map();
for (const example of examples.filter(({ commands }) => !commands.length)) {
    const module = unavailable(example, libraries);
    if (module !== null) {
        missing.set(example, module);
    }
}
function kindOf(example) {
    if (example.commands.length) {
        return "projects";
    }
    return missing.has(example) || example.expects.kind === "refused" ? "refused" : "accepted";
}
const groups = { accepted: [], refused: [], projects: [], ...Object.groupBy(examples, kindOf) };

mkdirSync(join(root, ".temp"), { recursive: true });
const work = mkdtempSync(join(root, `.temp/handbook-${name}-`));
const place = kind => join(work, kind);
writeList(work, groups);
writeAccepted(place("accepted"), groups.accepted);
writeRefused(place("refused"), groups.refused);
writeProjects(place("projects"), groups.projects);
console.log(`${name}: wrote ${examples.length} examples to ${relative(root, work)}/examples.md`);

async function check() {
    const context = { name, target, command, missing, fail, libraries: libraries.filter(({ made }) => made) };
    const steps = { accepted: checkAccepted, refused: checkRefused, projects: checkProjects };
    for (const [kind, step] of Object.entries(steps)) {
        if (groups[kind].length) {
            const start = performance.now();
            await step(place(kind), groups[kind], context);
            console.log(`${kind}: ${groups[kind].length} in ${Math.round((performance.now() - start) / 1000)} s`);
        }
    }
    if (name === "js") {
        pages.forEach(page => printedErrors(page, write, problem));
    }
}

if (!extract) {
    await check();
}
for (const failure of failures) {
    console.error("FAILED " + failure.trimEnd() + "\n");
}
const others = all.length - examples.length;
console.log(`${name}: ${examples.length} examples, ${others} only for other targets, ${failures.length} failures`);
process.exitCode = failures.length === 0 ? 0 : 1;
