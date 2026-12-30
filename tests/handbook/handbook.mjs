// TSONIC_JS=.../dist/start.mjs node tests/handbook/handbook.mjs [--target=js|mojo|csharp|rust] [--write] [PAGE_OR_FOLDER]
// A project belongs to one page. The source of each file is the complete code block.
// --write replaces the diagnostic blocks once the expected codes have been checked.
import { createRequire } from "node:module";
const ts = createRequire(new URL("../../compilers/shared/package.json", import.meta.url))("typescript");
import { application, nativeDriver } from "./handbook-native.mjs";
import { execFile } from "node:child_process";
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    statSync,
    writeFileSync,
} from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const book = join(root, "docs/handbook");
const input = resolve(process.argv.slice(2).find(argument => !argument.startsWith("--")) ?? book);
const write = process.argv.includes("--write");
const flags = process.argv.slice(2).filter(word => word.startsWith("--") && word !== "--write");
const targets = new Map([
    ["js", { jobs: 8, load: () => null }],
    [
        "mojo",
        {
            jobs: 6,
            load: () =>
                import(
                    resolve(process.env.TSONIC_MOJO_DRIVER ?? join(root, "compilers/mojo/test/support/handbook.mjs"))
                ),
        },
    ],
    ["csharp", { jobs: 2, load: () => nativeDriver("csharp") }],
    ["rust", { jobs: 1, load: () => nativeDriver("rust") }],
]);
const target = flags.length ? flags[0].slice(9) : "js";
if (flags.length > 1 || (flags.length && !flags[0].startsWith("--target=")) || !targets.has(target)) {
    throw new Error("Expected --target= followed by " + [...targets.keys()].join(", "));
}
const javascript = target === "js",
    mojo = target === "mojo";
if (write && !javascript) {
    throw new Error("Use --write on JavaScript to update shared diagnostics");
}
if (javascript && !process.env.TSONIC_JS) {
    throw new Error("Set TSONIC_JS to the start.mjs of a built tsonic-js.");
}
let command = javascript ? resolve(process.env.TSONIC_JS) : null;
const driver = await targets.get(target).load();
mkdirSync(join(root, ".temp"), { recursive: true });
const work = mkdtempSync(join(root, ".temp/handbook-"));
const failures = [];
const pages = statSync(input).isDirectory()
    ? readdirSync(input, { recursive: true })
          .filter(name => name.endsWith(".md"))
          .sort()
          .map(name => join(input, name))
    : [input];
if (!pages.length) {
    throw new Error("No handbook pages in " + input);
}

function run(args, cwd) {
    return new Promise(done =>
        execFile(process.execPath, args, { cwd, timeout: 60000 }, (error, output, errors) =>
            done({ status: error === null ? 0 : error.code, output, text: output + errors }),
        ),
    );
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
    const match = /^(ts|js|json|mojo|csharp|rust|sh)\s+\{(.*)\}$/.exec(info);
    if (!match) {
        throw new Error("Expected attributes in braces");
    }
    const kind = match[1];
    let rest = match[2].trim().replace(/\\([!-/:-@[-\x60{-~])/g, "$1");
    while (rest) {
        const attr =
            /^(file|project|call|gives|throws|refused|result|entry|prints|target)=(?:"([^"]*)"|'([^']*)')(?:\s+|$)/.exec(
                rest,
            );
        if (!attr || Object.hasOwn(result, attr[1])) {
            throw new Error("Invalid or repeated attribute at " + rest);
        }
        result[attr[1]] = attr[2] ?? attr[3];
        rest = rest.slice(attr[0].length);
    }
    if (result.target !== undefined && !targets.has(result.target)) {
        throw new Error("Unknown target " + result.target);
    }
    if (result.project !== undefined && !result.project.trim()) {
        throw new Error("Empty project name");
    }
    if (
        kind !== "ts" &&
        (!result.project || Object.keys(result).some(key => key !== "file" && key !== "project" && key !== "target"))
    ) {
        throw new Error("A command project needs a name and a path for each file");
    }
    if (kind === "sh") {
        if ("file" in result) {
            throw new Error("Give commands in a sh block with only project");
        }
        return result;
    }
    if (
        !result.file ||
        !/^(?:[\w.-]+\/)*[\w.-]+$/.test(result.file) ||
        result.file.split("/").some(name => name === "." || name === "..")
    ) {
        throw new Error("Expected a relative file name");
    }
    if (kind === "js" && !/\.(?:[cm]?js|d\.[cm]?ts)$/.test(result.file)) {
        throw new Error("Expected a JavaScript file or its declarations");
    }
    if (kind === "json" && !result.file.endsWith(".json")) {
        throw new Error("Expected a JSON file name");
    }
    if (kind === "js" && result.target !== "js") {
        throw new Error('Expected target="js"');
    }
    if (kind === "json" && /(?:^|\/)package\.json$/.test(result.file) && result.target !== "js") {
        throw new Error('Expected target="js"');
    }
    if (kind === "mojo" && (!result.file.endsWith(".mojo") || result.target !== "mojo")) {
        throw new Error('Expected a Mojo file with target="mojo"');
    }
    if (kind === "csharp" && (!result.file.endsWith(".cs") || result.target !== kind)) {
        throw new Error("Expected a C# file for csharp");
    }
    if (kind === "rust" && (!result.file.endsWith(".rs") || result.target !== kind)) {
        throw new Error("Expected a Rust file for rust");
    }
    if (kind !== "ts") {
        return result;
    }
    if (!result.file.endsWith(".ts")) {
        throw new Error("Expected a TypeScript file name relative to src");
    }
    if ("entry" in result && (result.entry !== "main" || !("refused" in result || "result" in result))) {
        throw new Error('Use entry="main" with refused or result="compiles"');
    }
    if (result.result !== undefined && result.result !== "compiles") {
        throw new Error('Expected result="compiles"');
    }
    const outcomes = ["prints", "gives", "throws", "refused", "result"].filter(key => key in result);
    if (outcomes.length > 1 || (!result.project && !outcomes.length)) {
        throw new Error("Give one expected outcome");
    }
    if (
        "call" in result !== ("gives" in result || "throws" in result) ||
        result.call?.trim() === "" ||
        result.gives?.trim() === ""
    ) {
        throw new Error("Use call with either gives or throws");
    }
    if ("refused" in result && !/^[A-Z_]+\d*(?: [A-Z_]+\d*)*$/.test(result.refused)) {
        throw new Error("Expected diagnostic codes");
    }
    return result;
}

function addFile(project, part, outcome) {
    const type = part.info.split(" ")[0];
    if (type === "sh") {
        if (!part.code.trim()) {
            throw new Error("Expected at least one command");
        }
        project.commands.push(...part.code.trimEnd().split("\n"));
        return;
    }
    const file = type === "ts" ? "src/" + outcome.file : outcome.file;
    if (project.sources.has(file)) {
        throw new Error("Repeated file " + file);
    }
    project.sources.set(file, part.code);
    if (!outcome.call && !outcome.refused && !outcome.result && !("prints" in outcome)) {
        return;
    }
    if (project.outcome) {
        throw new Error("A project needs just one outcome");
    }
    project.outcome = { ...outcome, file };
    project.part = part;
}

// A nested C# companion puts the shared files under the same folder as printed.
function colocate(sample) {
    const folders = new Set([...sample.sources.keys()].filter(file => file.endsWith(".cs")).map(dirname));
    if (folders.size === 0 || (folders.has("src") && folders.size === 1)) {
        return;
    }
    if (folders.size !== 1) {
        throw new Error("Ambiguous folder for shared sources");
    }
    const [folder] = folders;
    const path = file => (dirname(file) === "src" ? join(folder, file.slice(4)) : file);
    const files = new Map();
    for (const [file, code] of sample.sources) {
        const name = path(file);
        if (files.has(name)) {
            throw new Error("Repeated file " + name);
        }
        if (file === "tsonic.json") {
            const settings = JSON.parse(code);
            if (settings.main) {
                settings.main = path(settings.main);
            }
            files.set(name, JSON.stringify(settings));
        } else {
            files.set(name, code);
        }
    }
    sample.sources = files;
    if (sample.outcome) {
        sample.outcome.file = path(sample.outcome.file);
    }
}

// Map compiler locations to the source lines, including errors in another file of the project.
function described(sources, output) {
    const codes = [],
        shown = [];
    for (const line of output.split("\n")) {
        const found = /^(src\/.+\.ts):(\d+):(\d+) (\w+) (.*)$/.exec(line);
        if (!found) {
            continue;
        }
        const [, path, row, column, code, message] = found;
        const text = sources.get(path)?.split("\n")[row - 1];
        if (text === undefined) {
            throw new Error("Unknown diagnostic source " + line);
        }
        const start = text.length - text.trimStart().length;
        codes.push(code);
        if (sources.size > 1) {
            shown.push(path.slice(4) + ":" + row);
        }
        shown.push(text.trim(), " ".repeat(Math.max(0, column - 1 - start)) + "^ " + code + " " + message);
    }
    return { codes: codes.join(" "), text: shown.join("\n") + "\n" };
}

// Run each built example in its own process. Keep an exception from loading the
// library or parsing an expression separate from an exception thrown by the call.
const caller = `import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const library = {};
for (const { module, name } of JSON.parse(readFileSync("out/js/manifest.json", "utf8")).exports) {
    library[name] = (await import("./out/js/" + module))[name];
}
const outcome = JSON.parse(process.argv[2]);
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const call = new AsyncFunction(...Object.keys(library), "return (" + outcome.call + ")");
const invoke = () => call(...Object.values(library));
if ("throws" in outcome) await assert.rejects(invoke, { message: outcome.throws });
else assert.deepStrictEqual(await invoke(), await new Function("return (" + outcome.gives + ")")());
`;

function libraryFolder(field, folder) {
    return resolve(process.env["TSONIC_" + field] ?? join(root, folder));
}

function checkGpuSetup(text) {
    const readme = readFileSync(join(libraryFolder("GPU", "libs/packages/gpu"), "README.md"), "utf8");
    const version = /^max-core\s*=\s*"(==[\d.]+)"$/m.exec(readme)?.[1];
    if (!version) {
        failures.push("Missing max-core version in the GPU package README");
    } else if (!text.split("\n").includes(`pixi add "max-core${version}"`)) {
        failures.push(`gpu/first.md: use max-core${version} as in the GPU package README`);
    }
}

const packageNames = new Map([
    ["common:", "@tsonic/common"],
    ["node:", "@tsonic/node-" + (javascript ? "js" : "native")],
    ["js:", "@tsonic/globals-" + (javascript ? "js" : "native")],
    ["gpu:", "@tsonic/gpu"],
]);
const standard = {
    autoImport: ["lang:defaults", "common:prelude"],
    slash: { module: "common:pattern", export: "literal" },
};

// Use the same local source packages as the library tests. A dependency is
// visible only to a sample that imports a module it supplies.
function libraries(sources) {
    const packages = [];
    const suffix = javascript ? "js" : "native";
    const imports = [...sources]
        .filter(([name]) => name.endsWith(".ts"))
        .flatMap(([, text]) => ts.preProcessFile(text).importedFiles.map(file => file.fileName));
    for (const [prefix, field, folder] of [
        ["common:", "COMMON", "libs/common"],
        ["node:", "NODE_" + target.toUpperCase(), "libs/modules/node/" + suffix],
        ["js:", "GLOBALS_" + target.toUpperCase(), "libs/modules/js/" + suffix],
        ["@tsonic/json", "JSON", "libs/packages/json"],
        ["gpu:", "GPU", "libs/packages/gpu"],
        ["@tsonic/simd", "SIMD", "libs/packages/simd"],
        ["@tsonic/memory", "MEMORY", "libs/packages/memory"],
        ["@tsonic/pointers", "POINTERS", "libs/packages/pointers"],
    ]) {
        if (prefix === "gpu:" && !javascript && !mojo) {
            continue;
        }
        // Every example has the settings of a standard project, which include the prelude of common.
        const direct =
            prefix === "common:" ||
            imports.some(module =>
                prefix.endsWith(":") ? module.startsWith(prefix) : module === prefix || module.startsWith(prefix + "/"),
            );
        const key = "TSONIC_" + field,
            name = packageNames.get(prefix) ?? prefix;
        if (!direct && !packages.some(pkg => Object.hasOwn(pkg.dependencies, name))) {
            continue;
        }
        const source = libraryFolder(field, folder);
        const manifest = join(source, "package.json");
        if (!existsSync(manifest)) {
            throw new Error(`Missing ${name} in ${source}. Set ${key} to its folder.`);
        }
        const pkg = JSON.parse(readFileSync(manifest, "utf8"));
        if (pkg.name !== name || !pkg.version) {
            throw new Error(`Expected ${name} with a version in ${manifest}`);
        }
        packages.push({
            name,
            version: pkg.version,
            source,
            direct,
            files: pkg.files,
            dependencies: pkg.dependencies ?? {},
        });
    }
    return packages;
}

const installed = new Set();

// One folder above the examples holds each package once. The manifest of an example
// names only the packages that it imports.
function installOnce(name, source, files) {
    if (installed.has(name)) {
        return;
    }
    installed.add(name);
    const destination = join(work, "node_modules", name);
    mkdirSync(destination, { recursive: true });
    for (const file of ["package.json", ...files]) {
        if (existsSync(join(source, file))) {
            cpSync(join(source, file), join(destination, file), { recursive: true });
        }
    }
}

// The backend stands beside its libraries, as in an installed project.
function installBackend() {
    const source = resolve(dirname(command), "..");
    const pkg = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
    installOnce(pkg.name, source, pkg.files);
    const compiler = createRequire(join(source, "package.json")).resolve("typescript/package.json");
    installOnce("typescript", dirname(compiler), ["lib"]);
    for (const [name, folder] of [
        ["@tsonic/common", "libs/common"],
        ["@tsonic/platform-js", "libs/platform/js"],
        ["@tsonic/globals-js", "libs/modules/js/js"],
        ["@tsonic/node-js", "libs/modules/node/js"],
    ]) {
        const from = join(root, folder);
        installOnce(name, from, JSON.parse(readFileSync(join(from, "package.json"), "utf8")).files);
    }
    return join(work, "node_modules", pkg.name, relative(source, command));
}

function install(place, packages) {
    const dependencies = {};
    for (const { name, source, version, direct, files } of packages) {
        installOnce(name, source, files);
        if (direct) {
            dependencies[name] = version;
        }
    }
    if (!existsSync(join(place, "package.json"))) {
        writeFileSync(join(place, "package.json"), JSON.stringify({ private: true, type: "module", dependencies }));
    }
}

// Run one backend per handbook pass. The launcher's package lookup and the
// order of targets are tested with the launcher, not with these local builds.
function backendLine(line) {
    if ((!javascript && !mojo) || !line.startsWith("npx tsonic ")) {
        return line;
    }
    const args = line.slice("npx tsonic ".length);
    const command = args === "new " + target ? "new" : args;
    return (javascript ? "npx tsonic-js " : "pixi run tsonic-mojo ") + command;
}

async function runLine(line, place) {
    const [program, ...words] = line.trim().split(/\s+/);
    const start = program === "npx" && words.shift() === "tsonic-js";
    if (!start && program !== "node") {
        throw new Error("Expected node or npx tsonic-js in " + line);
    }
    const ran = await run(start ? [command, ...words] : words, place);
    commands += 1;
    if (ran.status !== 0) {
        throw new Error(line + "\n" + ran.text);
    }
}

function validate({ sources, outcome, commands }) {
    if (!outcome && !commands.length) {
        throw new Error("No outcome for the project");
    }
    if (outcome && commands.length) {
        throw new Error("A project needs just one outcome");
    }
    if (!commands.length && (sources.has("package.json") || sources.has("tsonic.json"))) {
        throw new Error("Check package settings with a sh block");
    }
}

function writeProject(place, sources) {
    mkdirSync(place, { recursive: true });
    for (const [file, code] of sources) {
        mkdirSync(dirname(join(place, file)), { recursive: true });
        writeFileSync(join(place, file), code);
    }
}

// These examples require a GPU provider. Each row fixes the complete C# diagnostic
// sequence. Cargo fails earlier, at the first missing direct dependency.
const gpuExamples = new Map([
    ["algorithms/largest", "LINK07"],
    ["buffers/histogram", "LINK07"],
    ["errors/invert", "LINK07"],
    ["first/main", "LINK07"],
    ["groups/tiles", "LINK07"],
    ["kernels/plane", "LINK07"],
    ["kernels/map", "LINK07"],
    ["kernels/bodies", "LINK07"],
    ["layer/main", "LINK07 LINK07 LINK07"],
    ["queues/overlap", "LINK07"],
    ["queues/devices", "LINK07"],
    ["values/force", "LINK07"],
    ["values/dot", "LINK07 KIND03 KIND03"],
]);

function gpuRefusal(name, outcome, made) {
    const key = name.slice(4, -3) + "/" + outcome.file.slice(4, -3);
    const codes = gpuExamples.get(key);
    if (!codes || outcome.result !== "compiles") {
        throw new Error("Missing GPU expectation for " + key);
    }
    const lines = made.text.split("\n").filter(line => /^(src\/.+\.ts:\d+:\d+|tsonic\.json) \w+ /.test(line));
    const actual = lines.map(line => line.split(" ")[1]).join(" ");
    const expected = target === "rust" ? "RUST_LINK" : codes;
    const names = lines.flatMap(line => line.match(/gpu:\w+/g)?.slice(0, 1) ?? []);
    const modules = target === "csharp" && key === "layer/main" ? "gpu:core gpu:algorithms gpu:math" : "gpu:core";
    if (made.status !== 1 || actual !== expected || names.join(" ") !== modules) {
        throw new Error("Expected " + expected + " for " + modules + "\n" + made.text);
    }
}

async function check({ name, place, sources, outcome, part, commands: lines }) {
    writeProject(place, sources);
    const packages = libraries(sources);
    if (!mojo) {
        install(place, packages);
    }
    if (lines.length) {
        if (javascript) {
            for (const line of lines) {
                await runLine(backendLine(line), place);
            }
        } else {
            await driver.commands(place, lines.map(backendLine), packages);
            commands += lines.length;
        }
        return;
    }
    const js = {};
    if (outcome.call) {
        const names = [...sources.get(outcome.file).matchAll(/^export\s+(?:async\s+)?function\*?\s*(\w+)/gm)].map(
            match => match[1],
        );
        if (!names.length) {
            throw new Error("The file with the call must export a function");
        }
        js.exports = { [outcome.file]: [...new Set(names)] };
    }
    const settings = { targets: javascript ? { js } : [target], ...standard };
    const program = "prints" in outcome;
    if (program || outcome.entry) {
        settings.main = outcome.file;
    }
    writeFileSync(join(place, "tsonic.json"), JSON.stringify(settings));
    const made = javascript
        ? await run([command, outcome.call || program ? "build" : "check"], place)
        : await driver.compile(place, packages, program);
    if (!javascript && !mojo && name.startsWith("gpu/")) {
        return gpuRefusal(name, outcome, made);
    }
    if (outcome.refused) {
        const said = described(sources, made.text);
        if (made.status !== 1 || said.codes !== outcome.refused) {
            throw new Error("Expected " + outcome.refused + "\n" + made.text);
        }
        if (javascript) {
            part.errors = said.text;
        }
        return;
    }
    if (made.status !== 0) {
        throw new Error(made.text);
    }
    if (program) {
        const ran = javascript ? await run(["out/js/start.mjs"], place) : await driver.execute(place, made.output);
        if (ran.status !== 0) {
            throw new Error("Program failed\n" + ran.text);
        }
        if (ran.output !== outcome.prints.replaceAll("\\n", "\n")) {
            throw new Error("Unexpected output " + JSON.stringify(ran.output));
        }
        return;
    }
    if (!outcome.call) {
        return;
    }
    writeFileSync(join(place, "call.mjs"), caller);
    const ran = await run(["call.mjs", JSON.stringify(outcome)], place);
    if (ran.status !== 0) {
        throw new Error(ran.text);
    }
}

// Values shared with native targets are literals, including exact 64-bit integers and special floats.
function literal(node) {
    if (ts.isArrayLiteralExpression(node)) {
        return node.elements.map(literal);
    }
    if (ts.isStringLiteral(node)) {
        return node.text;
    }
    if (ts.isNumericLiteral(node)) {
        return Number(node.text);
    }
    if (ts.isBigIntLiteral(node)) {
        return BigInt(node.text.slice(0, -1));
    }
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) {
        return -literal(node.operand);
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword) {
        return true;
    }
    if (node.kind === ts.SyntaxKind.FalseKeyword) {
        return false;
    }
    if (node.kind === ts.SyntaxKind.NullKeyword) {
        return null;
    }
    if (ts.isIdentifier(node) && node.text === "Infinity") {
        return Infinity;
    }
    if (ts.isIdentifier(node) && node.text === "NaN") {
        return NaN;
    }
    throw new Error("Expected a literal argument or result");
}

function expressionOf(text) {
    const source = ts.createSourceFile("example.mjs", "(" + text + ")", ts.ScriptTarget.Latest);
    if (source.parseDiagnostics.length || source.statements.length !== 1) {
        throw new Error("Invalid expression " + text);
    }
    return source.statements[0].expression.expression;
}

function calls({ call, gives, throws }) {
    const expression = expressionOf(call);
    const list = ts.isArrayLiteralExpression(expression);
    const items = list ? expression.elements : [expression];
    const answer = gives === undefined ? undefined : literal(expressionOf(gives));
    const spread = items.length === 1 && ts.isSpreadElement(items[0]);
    if (!items.length) {
        throw new Error("Expected at least one call");
    }
    if (list && (!Array.isArray(answer) || (!spread && answer.length !== items.length))) {
        throw new Error("Expected one answer per call");
    }
    return items.map((item, i) => {
        const value = spread ? item.expression : item;
        const wait = ts.isAwaitExpression(value);
        const fn = wait ? value.expression : value;
        if (!ts.isCallExpression(fn) || !ts.isIdentifier(fn.expression)) {
            throw new Error("Expected a call of an exported function");
        }
        const inputs = fn.arguments.map(literal);
        return { name: fn.expression.text, wait, inputs, spread, gives: list && !spread ? answer[i] : answer, throws };
    });
}

function report(sample, error) {
    failures.push(`${sample.name}: ${sample.part?.info ?? sample.info}\n${error.message}`);
}

async function grouped(place, projects) {
    const batch = projects.map(({ outcome, sources }) => ({ outcome, sources, calls: calls(outcome) }));
    const { files, entry } = application(batch);
    writeProject(place, files);
    writeFileSync(join(place, "tsonic.json"), JSON.stringify({ main: entry, targets: [target], ...standard }));
    const packages = libraries(files);
    if (!mojo) {
        install(place, packages);
    }
    const built = await driver.compile(place, packages, true);
    if (built.status !== 0) {
        throw new Error(built.text);
    }
    const ran = await driver.execute(place, built.output);
    if (ran.status !== 0) {
        throw new Error(ran.text);
    }
}

async function pageCalls(place, projects) {
    try {
        await grouped(place, projects);
    } catch (error) {
        if (projects.length === 1) {
            return report(projects[0], error);
        }
        let failed = false;
        for (const sample of projects) {
            try {
                await grouped(sample.place, [sample]);
            } catch (individual) {
                report(sample, individual);
                failed = true;
            }
        }
        if (!failed) {
            report(projects[0], error);
        }
    }
}

if (javascript) {
    command = installBackend();
}
let commands = 0,
    other = 0;
const samples = [],
    chapters = [],
    jobs = [];
for (const path of pages) {
    const name = relative(book, path),
        text = readFileSync(path, "utf8"),
        parts = partsOf(text);
    if ((javascript || mojo) && path === join(book, "gpu/first.md")) {
        checkGpuSetup(text);
    }
    const project = join(work, String(chapters.length)),
        groups = new Map();
    chapters.push({ path, name, text, parts });
    mkdirSync(project);
    for (const part of parts) {
        const { info, code } = part;
        if (info === undefined) {
            if (/^```(?:ts|js|mojo|csharp|rust|json|sh)\b/m.test(part.text)) {
                failures.push(name + ": unclosed example fence");
            }
            continue;
        }
        if (info.includes("`")) {
            failures.push(name + ": a backtick in the opening fence makes the example ordinary prose");
            continue;
        }
        if (info === "ts sketch") {
            continue;
        }
        if (/^(?:ts|js|mojo)\b|^(?:json|sh|csharp|rust)\s/.test(info)) {
            try {
                if (/^\/\/ ---$/m.test(code)) {
                    throw new Error("An example cannot hide declarations");
                }
                const outcome = attributes(info),
                    key = outcome.project ?? part;
                if (outcome.refused && outcome.target && outcome.target !== "js") {
                    part.nativeRefusal = true;
                }
                if (!groups.has(key)) {
                    groups.set(key, new Map());
                }
                const group = groups.get(key);
                for (const kind of outcome.target ? [outcome.target] : targets.keys()) {
                    if (!group.has(kind)) {
                        group.set(kind, { name, info, sources: new Map(), commands: [] });
                    }
                    addFile(group.get(kind), part, outcome);
                }
            } catch (error) {
                failures.push(`${name}: ${info}\n${error.message}`);
            }
        }
    }
    const batch = [];
    for (const group of groups.values()) {
        for (const [kind, sample] of group) {
            try {
                if (kind === "csharp") {
                    colocate(sample);
                }
                validate(sample);
            } catch (error) {
                report(sample, new Error(kind + " " + error.message));
                group.delete(kind);
            }
        }
        if (!group.has(target)) {
            if (group.size) {
                other++;
            }
            continue;
        }
        const sample = group.get(target);
        sample.place = join(project, "sample" + samples.length);
        samples.push(sample);
        if (!javascript && sample.outcome?.call) {
            if ([...sample.sources.keys()].some(path => /\.(cs|rs)$/.test(path))) {
                jobs.push(() => pageCalls(sample.place, [sample]));
            } else {
                batch.push(sample);
            }
        } else {
            jobs.push(async () => {
                try {
                    await check(sample);
                } catch (error) {
                    report(sample, error);
                }
            });
        }
    }
    if (batch.length) {
        jobs.push(() => pageCalls(join(project, "batch"), batch));
    }
}

let next = 0;
await Promise.all(
    Array.from({ length: Math.min(targets.get(target).jobs, availableParallelism()) }, async () => {
        while (next < jobs.length) {
            await jobs[next++]();
        }
    }),
);

if (javascript) {
    for (const { path, name, text, parts } of chapters) {
        const output = [];
        for (let i = 0; i < parts.length; i += 1) {
            const part = parts[i];
            if (part.info === "errors") {
                failures.push(name + ": unexpected diagnostic block");
            }
            output.push(part.text);
            if (part.nativeRefusal) {
                if (parts[i + 1]?.text !== "\n" || parts[i + 2]?.info !== "errors") {
                    failures.push(name + ": missing native diagnostic block");
                } else {
                    output.push(parts[++i].text, parts[++i].text);
                }
                continue;
            }
            if (part.errors === undefined) {
                continue;
            }
            output.push("\n```errors\n" + part.errors + "```\n");
            if (parts[i + 1]?.text === "\n" && parts[i + 2]?.info === "errors") {
                i += 2;
            }
        }
        const updated = output.join("");
        if (updated === text) {
            continue;
        }
        if (write) {
            writeFileSync(path, updated);
        } else {
            failures.push(`${name}: the errors in the text differ from the compiler. Run with --write.`);
        }
    }
}

for (const failure of failures) {
    console.error("FAILED " + failure + "\n");
}
console.log(
    `${target}: ${samples.length} samples and ${commands} commands, ${other} only for other targets, ${failures.length} failures`,
);
process.exitCode = failures.length === 0 ? 0 : 1;
