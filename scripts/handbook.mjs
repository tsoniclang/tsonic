// TSONIC_JS=.../dist/start.mjs node scripts/handbook.mjs [--write] [PAGE_OR_FOLDER]
// A project belongs to one page. The source of each file is the complete code block.
// --write replaces the diagnostic blocks once the expected codes have been checked.
import ts from "typescript";
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const book = join(root, "docs/handbook");
const input = resolve(process.argv.slice(2).find(argument => !argument.startsWith("--")) ?? book);
const write = process.argv.includes("--write");
if (!process.env.TSONIC_JS) throw new Error("Set TSONIC_JS to the start.mjs of a built tsonic-js.");
const command = resolve(process.env.TSONIC_JS);
mkdirSync(join(root, ".temp"), { recursive: true });
const work = mkdtempSync(join(root, ".temp/handbook-"));
const failures = [];
const pages = statSync(input).isDirectory()
    ? readdirSync(input, { recursive: true }).filter(name => name.endsWith(".md")).sort().map(name => join(input, name))
    : [input];
if (!pages.length) throw new Error("No handbook pages in " + input);

function run(args, cwd) {
    return new Promise(done => execFile(process.execPath, args, { cwd, timeout: 60000 },
        (error, output, errors) => done({ status: error === null ? 0 : error.code, text: output + errors })));
}

// Keep the prose and the spelling of each opening fence for --write.
function partsOf(text) {
    return text.split(/^(```[^\n]+\n[^]*?^```(?:\n|$))/m).map(part => {
        const fence = /^```([^\n]+)\n([^]*)^```(?:\n|$)/m.exec(part);
        return fence === null ? { text: part } : { text: part, info: fence[1], code: fence[2] };
    });
}

function attributes(info) {
    const result = {};
    const match = /^ts\s+\{(.*)\}$/.exec(info);
    if (!match) throw new Error("Expected attributes in braces");
    let rest = match[1].trim();
    while (rest) {
        const attr = /^(file|project|call|gives|throws|refused|result)=(?:"([^"]*)"|'([^']*)')(?:\s+|$)/.exec(rest);
        if (!attr || Object.hasOwn(result, attr[1])) throw new Error("Invalid or repeated attribute at " + rest);
        result[attr[1]] = attr[2] ?? attr[3];
        rest = rest.slice(attr[0].length);
    }
    if (!/^(?:[\w.-]+\/)*[\w.-]+\.ts$/.test(result.file) || result.file.split("/").some(name => name === "." || name === "..")) {
        throw new Error("Expected a TypeScript file name relative to src");
    }
    if (result.project !== undefined && !result.project.trim()) throw new Error("Empty project name");
    if (result.result !== undefined && result.result !== "compiles") throw new Error('Expected result="compiles"');
    const outcomes = ["gives", "throws", "refused", "result"].filter(key => key in result);
    if (outcomes.length > 1 || (!result.project && !outcomes.length)) throw new Error("Give one expected outcome");
    if (("call" in result) !== ("gives" in result || "throws" in result) || result.call?.trim() === "" || result.gives?.trim() === "") {
        throw new Error("Use call with either gives or throws");
    }
    if ("refused" in result && !/^[A-Z_]+\d*(?: [A-Z_]+\d*)*$/.test(result.refused)) throw new Error("Expected diagnostic codes");
    return result;
}

// Old pages use one file per sample. This reader goes away with the last old page.
function example(part) {
    const old = /^ts (run|compiles|fails)\b *(.*)$/.exec(part.info);
    if (!old) {
        if (/^\/\/ ---$/m.test(part.code)) throw new Error("An example cannot hide declarations");
        return attributes(part.info);
    }
    const [, mode, text] = old;
    if (mode === "compiles") return { file: "main.ts", result: mode };
    if (mode === "fails") return { file: "main.ts", refused: text };
    const cut = text.lastIndexOf(" = ");
    return { file: "main.ts", call: text.slice(0, cut), gives: text.slice(cut + 3) };
}

function addFile(project, part, outcome) {
    const file = "src/" + outcome.file;
    if (project.sources.has(file)) throw new Error("Repeated file " + file);
    project.sources.set(file, part.code);
    if (!outcome.call && !outcome.refused && !outcome.result) return;
    if (project.outcome) throw new Error("A project needs just one outcome");
    project.outcome = { ...outcome, file };
    project.part = part;
}

// Map compiler locations to the source lines, including errors in another file of the project.
function described(sources, output) {
    const codes = [], shown = [];
    for (const line of output.split("\n")) {
        const found = /^(src\/.+\.ts):(\d+):(\d+) (\w+) (.*)$/.exec(line);
        if (!found) continue;
        const [, path, row, column, code, message] = found;
        const text = sources.get(path)?.split("\n")[row - 1];
        if (text === undefined) throw new Error("Unknown diagnostic source " + line);
        const start = text.length - text.trimStart().length;
        codes.push(code);
        if (sources.size > 1) shown.push(path.slice(4) + ":" + row);
        shown.push(text.trim(), " ".repeat(Math.max(0, column - 1 - start)) + "^ " + code + " " + message);
    }
    return { codes: codes.join(" "), text: shown.join("\n") + "\n" };
}

// Run each built example in its own process. Keep an exception from loading the
// library or parsing an expression separate from an exception thrown by the call.
const caller = `import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const library = { finished: start => new Promise((done, fail) => start().take(({ ok, value }) => ok ? done(value) : fail(value))) };
for (const { module, name } of JSON.parse(readFileSync("out/js/manifest.json", "utf8")).entries) {
    library[name] = (await import("./out/js/" + module))[name];
}
const outcome = JSON.parse(process.argv[2]);
const call = new Function(...Object.keys(library), "return (" + outcome.call + ")");
const invoke = async () => call(...Object.values(library));
if ("throws" in outcome) await assert.rejects(invoke, { message: outcome.throws });
else assert.deepStrictEqual(await invoke(), await new Function("return (" + outcome.gives + ")")());
`;

// Use the same local source packages as the library tests. A dependency is
// visible only to a sample that imports a module it supplies.
function libraries(place, sources) {
    const dependencies = {};
    const imports = [...sources.values()].flatMap(text => ts.preProcessFile(text).importedFiles.map(file => file.fileName));
    for (const [prefix, key, folder, name] of [
        ["node:", "TSONIC_NODE_JS", "node-js", "@tsonic/node-js"],
        ["js:", "TSONIC_GLOBALS_JS", "globals-js", "@tsonic/globals-js"],
        ["@tsonic/json", "TSONIC_JSON", "libs/json", "@tsonic/json"],
    ]) {
        if (!imports.some(module => prefix.endsWith(":") ? module.startsWith(prefix) : module === prefix)) continue;
        const source = resolve(process.env[key] ?? join(root, "..", folder));
        const manifest = join(source, "package.json");
        if (!existsSync(manifest)) throw new Error(`Missing ${name} in ${source}. Set ${key} to its folder.`);
        const pkg = JSON.parse(readFileSync(manifest, "utf8"));
        if (pkg.name !== name || !pkg.version) throw new Error(`Expected ${name} with a version in ${manifest}`);
        const destination = join(place, "node_modules", name);
        mkdirSync(dirname(destination), { recursive: true });
        symlinkSync(source, destination, "dir");
        dependencies[name] = pkg.version;
    }
    if (Object.keys(dependencies).length) {
        writeFileSync(join(place, "package.json"), JSON.stringify({ private: true, type: "module", dependencies }));
    }
}

async function check({ place, sources, outcome, part }) {
    if (!outcome) throw new Error("No outcome for the project");
    for (const [file, code] of sources) {
        mkdirSync(dirname(join(place, file)), { recursive: true });
        writeFileSync(join(place, file), code);
    }
    libraries(place, sources);
    const js = {};
    if (outcome.call) {
        const names = [...sources.get(outcome.file).matchAll(/^export\s+(?:async\s+)?function\*?\s*(\w+)/gm)].map(match => match[1]);
        if (!names.length) throw new Error("The file with the call must export a function");
        js.exports = { [outcome.file]: [...new Set(names)] };
    }
    writeFileSync(join(place, "tsonic.json"), JSON.stringify({ targets: { js } }));
    const made = await run([command, outcome.call ? "build" : "check"], place);
    if (outcome.refused) {
        const said = described(sources, made.text);
        if (made.status !== 1 || said.codes !== outcome.refused) throw new Error("Expected " + outcome.refused + "\n" + made.text);
        part.errors = said.text;
        return;
    }
    if (made.status !== 0) throw new Error(made.text);
    if (!outcome.call) return;
    writeFileSync(join(place, "call.mjs"), caller);
    const ran = await run(["call.mjs", JSON.stringify(outcome)], place);
    if (ran.status !== 0) throw new Error(ran.text);
}

let commands = 0;
const samples = [], chapters = [];
for (const path of pages) {
    const name = relative(book, path), text = readFileSync(path, "utf8"), parts = partsOf(text);
    const project = join(work, String(chapters.length)), groups = new Map();
    chapters.push({ path, name, text, parts });
    mkdirSync(project);
    const packages = join(root, "test/handbook", name.slice(0, -3));
    if (!name.startsWith("..") && existsSync(packages)) cpSync(packages, join(project, "node_modules"), { recursive: true });
    for (const part of parts) {
        const { info, code } = part;
        if (info === undefined) {
            if (/^```ts\b/m.test(part.text)) failures.push(name + ": unclosed TypeScript fence");
            continue;
        }
        if (info === "ts sketch") continue;
        const file = /^\w+ file (\S+)$/.exec(info);
        if (file) {
            mkdirSync(dirname(join(project, file[1])), { recursive: true });
            writeFileSync(join(project, file[1]), code);
        } else if (info === "sh run") {
            for (const line of code.trimEnd().split("\n")) {
                const [program, ...words] = line.split(" ");
                const ran = await run(program === "npx" ? [command, ...words.slice(1)] : words, project);
                commands += 1;
                if (ran.status !== 0) failures.push(`${name}: ${line}\n${ran.text}`);
            }
        } else if (/^ts\b/.test(info)) {
            try {
                const outcome = example(part);
                const key = outcome.project ?? part;
                if (!groups.has(key)) {
                    const sample = { name, info, place: join(project, "sample" + samples.length), sources: new Map() };
                    groups.set(key, sample);
                    samples.push(sample);
                }
                addFile(groups.get(key), part, outcome);
            } catch (error) { failures.push(`${name}: ${info}\n${error.message}`); }
        }
    }
}

let next = 0;
await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, async () => {
    while (next < samples.length) {
        const sample = samples[next++];
        try { await check(sample); }
        catch (error) { failures.push(`${sample.name}: ${sample.part?.info ?? sample.info}\n${error.message}`); }
    }
}));

for (const { path, name, text, parts } of chapters) {
    const output = [];
    for (let i = 0; i < parts.length; i += 1) {
        const part = parts[i];
        if (part.info === "errors") failures.push(name + ": unexpected diagnostic block");
        output.push(part.text);
        if (part.errors === undefined) continue;
        output.push("\n```errors\n" + part.errors + "```\n");
        if (parts[i + 1]?.text === "\n" && parts[i + 2]?.info === "errors") i += 2;
    }
    const updated = output.join("");
    if (updated === text) continue;
    if (write) writeFileSync(path, updated);
    else failures.push(`${name}: the errors in the text differ from the compiler. Run with --write.`);
}

for (const failure of failures) console.error("FAILED " + failure + "\n");
console.log(`${samples.length} samples and ${commands} commands, ${failures.length} failures`);
process.exitCode = failures.length === 0 ? 0 : 1;
