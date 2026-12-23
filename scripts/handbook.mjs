// Compiles and runs the code in docs/handbook. A fence is one of
//   ```ts run example() = 42    compiled and called; the result is compared
//   ```ts compiles              compiled; `ts compiles worker` for worker output
//   ```ts fails LOCAL01         refused with these codes; an `errors` fence follows
//   ```js file NAME             written to a folder of the chapter
//   ```sh run                   run in that folder, in the order of the chapter
//   ```ts sketch                shown only
// test/handbook/CHAPTER has packages that stand in for those of npm. No downloaded code runs.
// Lines above "// ---" belong to the sample. The website does not show them.
//
//   TSONIC_JS=PROGRAM node scripts/handbook.mjs [--write] [FOLDER]
//
// PROGRAM is the file start.mjs of a built tsonic-js. Each sample is a package of its own.
// --write puts the errors of the compiler into the text. FOLDER is docs/handbook
// unless another one is given.
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const folder = process.argv.slice(2).find(argument => !argument.startsWith("--"));
const book = folder === undefined ? join(root, "docs/handbook") : resolve(folder);
if (process.env.TSONIC_JS === undefined) throw new Error("TSONIC_JS has to name the file start.mjs of a built tsonic-js.");
const command = resolve(process.env.TSONIC_JS);
const write = process.argv.includes("--write");
mkdirSync(join(root, ".temp"), { recursive: true });
const work = mkdtempSync(join(root, ".temp/handbook-"));
const failures = [];

function run(args, cwd) {
    return new Promise(done => execFile(process.execPath, args, { cwd, timeout: 60000 }, (error, output, errors) => done({ ok: error === null, text: output + errors })));
}

// Splits a chapter into fences and the text between them.
function partsOf(text) {
    return text.split(/^(```[^\n]+\n[^]*?^```\n)/m).map(part => {
        const fence = /^```([^\n]+)\n([^]*)^```\n$/m.exec(part);
        return fence === null ? { text: part } : { info: fence[1], code: fence[2] };
    });
}

const textOf = part => part.info === undefined ? part.text : "```" + part.info + "\n" + part.code + "```\n";

// Shows the line of each error with a mark below the place.
function described(source, output) {
    const lines = source.split("\n"), codes = [], shown = [];
    for (const line of output.split("\n")) {
        const found = /^src\/main\.ts:(\d+):(\d+) (\w+) (.*)$/.exec(line);
        if (found === null) continue;
        const [, row, column, code, message] = found;
        const text = lines[row - 1], start = text.length - text.trimStart().length;
        codes.push(code);
        shown.push(text.trim(), " ".repeat(Math.max(0, column - 1 - start)) + "^ " + code + " " + message);
    }
    return { codes: codes.join(" "), text: shown.join("\n") + "\n" };
}

const caller = `import { readFileSync } from "node:fs";
const library = { finished: start => new Promise((done, fail) => start().take(({ ok, value }) => ok ? done(value) : fail(value))) };
for (const { module, name } of JSON.parse(readFileSync("out/js/manifest.json", "utf8")).entries) library[name] = (await import(process.cwd() + "/out/js/" + module))[name];
export const result = await new Function(...Object.keys(library), "return EXPRESSION")(...Object.values(library));
export const wanted = await new Function("return WANTED")();
`;

async function check(sample) {
    const { chapter, info, code, place } = sample;
    const [, mode, rest] = /^ts (\w+) ?(.*)$/.exec(info);
    const fail = why => failures.push(`${chapter}: ${info}\n${why}\n${code}`);
    mkdirSync(join(place, "src"), { recursive: true });
    writeFileSync(join(place, "src/main.ts"), code);
    const names = [...code.matchAll(/^export (?:async )?function\*? ?(\w+)/gm)].map(match => match[1]);
    const own = names.length === 0 ? {} : { exports: { "src/main.ts": names }, worker: mode === "compiles" && rest === "worker" };
    writeFileSync(join(place, "tsonic.json"), JSON.stringify({ targets: { js: own } }));
    const made = await run([command, mode === "run" ? "build" : "check"], place);
    if (mode === "fails") {
        const said = described(code, made.text);
        if (made.ok || said.codes !== rest) fail(made.text);
        sample.errors = said.text;
        return;
    }
    if (!made.ok) return fail(made.text);
    if (mode === "compiles") return;
    const cut = rest.lastIndexOf(" = "), expression = rest.slice(0, cut), wanted = rest.slice(cut + 3);
    writeFileSync(join(place, "call.mjs"), caller.replace("EXPRESSION", () => expression.replaceAll("\\", "\\\\").replaceAll('"', '\\"'))
        .replace("WANTED", () => wanted.replaceAll("\\", "\\\\").replaceAll('"', '\\"')) + `import { isDeepStrictEqual, inspect } from "node:util";\nif (!isDeepStrictEqual(result, wanted)) { console.error("is", inspect(result)); process.exitCode = 1; }\n`);
    const ran = await run(["call.mjs"], place);
    if (!ran.ok) fail(ran.text);
}

const chapters = readdirSync(book).filter(name => name.endsWith(".md")).sort().map(name => ({ name, parts: partsOf(readFileSync(join(book, name), "utf8")) }));
const samples = [];
let commands = 0;
for (const { name, parts } of chapters) {
    const project = join(work, name.slice(0, -3));
    mkdirSync(project);
    const packages = join(root, "test/handbook", name.slice(0, -3));
    if (existsSync(packages)) cpSync(packages, join(project, "node_modules"), { recursive: true });
    for (const part of parts) {
        const { info, code } = part;
        if (info === undefined || info === "ts sketch") continue;
        const file = /^\w+ file (\S+)$/.exec(info);
        if (file !== null) {
            mkdirSync(dirname(join(project, file[1])), { recursive: true });
            writeFileSync(join(project, file[1]), code);
        } else if (info === "sh run") {
            for (const line of code.trimEnd().split("\n")) {
                const [program, ...words] = line.split(" ");
                const ran = await run(program === "npx" ? [command, ...words.slice(1)] : words, project);
                commands += 1;
                if (!ran.ok) failures.push(`${name}: ${line}\n${ran.text}`);
            }
        } else if (/^ts (run|compiles|fails)\b/.test(info)) {
            part.chapter = name;
            part.place = join(project, "sample" + samples.length);
            samples.push(part);
        } else if (/^ts\b/.test(info)) failures.push(`${name}: unknown kind of sample: ${info}`);
    }
}

let next = 0;
await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, async () => { while (next < samples.length) await check(samples[next++]); }));

for (const { name, parts } of chapters) {
    const output = [];
    for (let i = 0; i < parts.length; i += 1) {
        output.push(textOf(parts[i]));
        const { errors } = parts[i];
        if (errors === undefined) continue;
        output.push("\n" + textOf({ info: "errors", code: errors }));
        if (parts[i + 1].text === "\n" && parts[i + 2]?.info === "errors") i += 2;
    }
    const text = output.join(""), old = readFileSync(join(book, name), "utf8");
    if (text === old) continue;
    if (write) writeFileSync(join(book, name), text);
    else failures.push(`${name}: the errors in the text are not those of the compiler. Run with --write.`);
}

for (const failure of failures) console.error("FAILED " + failure + "\n");
console.log(`${samples.length} samples and ${commands} commands, ${failures.length} failures`);
process.exitCode = failures.length === 0 ? 0 : 1;
