// The fences of a page, their attributes and the examples that they form.
import { readFileSync, writeFileSync } from "node:fs";
import { callsOf } from "./expected.mjs";

export const targetNames = ["js", "mojo", "csharp", "rust"];
const languages = { mojo: ".mojo", csharp: ".cs", rust: ".rs" };

// Keep the prose and the spelling of each opening fence for --write. `line` is that of the fence.
function partsOf(text) {
    let line = 1;
    return text.split(/^(```[^\n]+\n[^]*?^```(?:\n|$))/m).map(part => {
        const fence = /^```([^\n]+)\n([^]*)^```(?:\n|$)/m.exec(part);
        const row = { text: part, line, info: fence?.[1], code: fence?.[2] };
        line += part.split("\n").length - 1;
        return row;
    });
}

function checkFile(kind, { file, target }) {
    const path = /^(?:[\w.-]+\/)*[\w.-]+$/;
    if (!file || !path.test(file) || file.split("/").some(name => name === "." || name === "..")) {
        throw new Error("Expected a relative file name");
    }
    if (kind === "js" && !/\.(?:[cm]?js|d\.[cm]?ts)$/.test(file)) {
        throw new Error("Expected a JavaScript file or its declarations");
    }
    if (kind === "json" && !file.endsWith(".json")) {
        throw new Error("Expected a JSON file name");
    }
    if (kind === "ts" && !file.endsWith(".ts")) {
        throw new Error("Expected a TypeScript file name relative to src");
    }
    if (kind === "js" && target !== "js") {
        throw new Error('Expected target="js"');
    }
    if (Object.hasOwn(languages, kind) && (!file.endsWith(languages[kind]) || target !== kind)) {
        throw new Error(`Expected a file ${languages[kind]} with target="${kind}"`);
    }
}

function checkOutcome(row) {
    if ("entry" in row && (row.entry !== "main" || !("refused" in row || "result" in row))) {
        throw new Error('Use entry="main" with refused or result="compiles"');
    }
    if (row.result !== undefined && row.result !== "compiles") {
        throw new Error('Expected result="compiles"');
    }
    const outcomes = ["prints", "gives", "throws", "refused", "result"].filter(key => key in row);
    if (outcomes.length > 1 || (!row.project && !outcomes.length)) {
        throw new Error("Give one expected outcome");
    }
    if ("call" in row !== ("gives" in row || "throws" in row) || row.call?.trim() === "" || row.gives?.trim() === "") {
        throw new Error("Use call with either gives or throws");
    }
    if ("refused" in row && !/^[A-Z_]+\d*(?: [A-Z_]+\d*)*$/.test(row.refused)) {
        throw new Error("Expected diagnostic codes");
    }
}

export function attributesOf(info) {
    const match = /^(ts|js|json|mojo|csharp|rust|sh)\s+\{(.*)\}$/.exec(info);
    if (!match) {
        throw new Error("Expected attributes in braces");
    }
    const kind = match[1],
        row = {};
    let rest = match[2].trim().replace(/\\([!-/:-@[-\x60{-~])/g, "$1");
    while (rest) {
        const attribute =
            /^(file|project|call|gives|throws|refused|result|entry|prints|target)=(?:"([^"]*)"|'([^']*)')(?:\s+|$)/.exec(
                rest,
            );
        if (!attribute || Object.hasOwn(row, attribute[1])) {
            throw new Error("Invalid or repeated attribute at " + rest);
        }
        row[attribute[1]] = attribute[2] ?? attribute[3];
        rest = rest.slice(attribute[0].length);
    }
    if (row.target !== undefined && !targetNames.includes(row.target)) {
        throw new Error("Unknown target " + row.target);
    }
    if (row.project !== undefined && !row.project.trim()) {
        throw new Error("Empty project name");
    }
    if (kind !== "ts" && (!row.project || Object.keys(row).some(key => !["file", "project", "target"].includes(key)))) {
        throw new Error("A project with other files needs a name, and a path for each file");
    }
    if (kind === "sh") {
        if ("file" in row) {
            throw new Error("Give commands in a sh block with only project");
        }
    } else {
        checkFile(kind, row);
    }
    if (kind === "ts") {
        checkOutcome(row);
    }
    return { kind, ...row };
}

// Adds a block to the example of one target.
function addPart(example, part, row) {
    if (row.kind === "sh") {
        if (!part.code.trim()) {
            throw new Error("Expected at least one command");
        }
        example.commands.push(...part.code.trimEnd().split("\n"));
        return;
    }
    const file = row.kind === "ts" ? "src/" + row.file : row.file;
    if (example.sources.has(file)) {
        throw new Error("Repeated file " + file);
    }
    example.sources.set(file, { code: part.code, line: part.line });
    const outcome = ["prints", "gives", "throws", "refused", "result"].find(key => key in row);
    if (outcome === undefined) {
        return;
    }
    if (example.expects) {
        throw new Error("A project needs just one outcome");
    }
    example.line = part.line;
    example.part = part;
    example.file = file;
    example.expects = { kind: "call" in row ? "call" : outcome, entry: row.entry === "main", text: outcome };
    if (row.call) {
        example.expects.calls = callsOf(row);
        example.expects.text = `${row.call} ${outcome} ${row[outcome]}`;
    } else if (outcome === "prints") {
        example.expects.output = row.prints.replaceAll("\\n", "\n");
        example.expects.text = "prints " + JSON.stringify(example.expects.output);
    } else if (outcome === "refused") {
        example.expects.codes = row.refused;
        example.expects.text = "refused with " + row.refused;
    } else {
        example.expects.text = "compiles";
    }
}

// A project with printed settings names every target, as a reader's project does. Give each target the
// declaration files of the others, so that a module they select exists.
function shareDeclarations(group) {
    const files = [...group.values()].flatMap(example => [...example.sources]);
    for (const [target, { sources }] of group) {
        if (!sources.has("tsonic.json")) {
            continue;
        }
        for (const [file, source] of files) {
            const suffix = /\.(js|mojo|csharp|rust)\.ts$/.exec(file);
            if (suffix !== null && suffix[1] !== target) {
                sources.set(file, source);
            }
        }
    }
}

function checkExample({ sources, expects, commands }) {
    if (!expects && !commands.length) {
        throw new Error("No outcome for the project");
    }
    if (expects && commands.length) {
        throw new Error("A project needs just one outcome");
    }
    if (!commands.length && (sources.has("package.json") || sources.has("tsonic.json"))) {
        throw new Error("Check package settings with a sh block");
    }
}

const checkedFence = /^(?:ts|js|mojo)\b|^(?:json|sh|csharp|rust)\s/;

// Reads one page. `problem(line, message)` reports a mistake in it.
export function readPage(path, name, problem) {
    const text = readFileSync(path, "utf8"),
        parts = partsOf(text),
        groups = new Map();
    for (const part of parts) {
        const { info, line } = part;
        if (info === undefined) {
            if (/^```(?:ts|js|mojo|csharp|rust|json|sh)\b/m.test(part.text)) {
                problem(line, "An example fence is not closed");
            }
            continue;
        }
        if (info.includes("`")) {
            problem(line, "A backtick in the opening fence makes the example ordinary prose");
            continue;
        }
        if (info === "ts sketch" || !checkedFence.test(info)) {
            continue;
        }
        try {
            if (/^\/\/ ---$/m.test(part.code)) {
                throw new Error("An example cannot hide declarations");
            }
            const row = attributesOf(info),
                key = row.project ?? part;
            // The page shows the text of one other target. --write cannot make it.
            part.kept = row.refused !== undefined && ![undefined, "js"].includes(row.target);
            const group = groups.get(key) ?? new Map();
            groups.set(key, group);
            for (const target of row.target ? [row.target] : targetNames) {
                if (!group.has(target)) {
                    const label = row.project ?? row.file.replace(/(?:\.(?:js|mojo|csharp|rust))?\.ts$/, "");
                    group.set(target, { page: name, line, label, sources: new Map(), commands: [] });
                }
                addPart(group.get(target), part, row);
            }
        } catch (error) {
            problem(line, error.message);
        }
    }
    for (const group of groups.values()) {
        shareDeclarations(group);
        for (const [target, example] of group) {
            try {
                checkExample(example);
            } catch (error) {
                problem(example.line, `${error.message} (${target})`);
                group.delete(target);
            }
        }
    }
    return { path, name, text, parts, groups: [...groups.values()] };
}

// Compares the printed diagnostics of a page with those of the examples, or writes them.
export function printedErrors({ path, name, text, parts }, write, problem) {
    const output = [];
    for (let i = 0; i < parts.length; i += 1) {
        const part = parts[i],
            shown = parts[i + 1]?.text === "\n" && parts[i + 2]?.info === "errors" ? parts[i + 2] : null;
        if (part.info === "errors") {
            problem(name, part.line, "This diagnostic follows no refused example");
        }
        output.push(part.text);
        if (part.kept && shown === null) {
            problem(name, part.line, "The diagnostic of this target is missing");
        }
        if (part.errors !== undefined && shown?.code !== part.errors) {
            output.push("\n```errors\n" + part.errors + "```\n");
            if (!write) {
                problem(name, part.line, "The printed diagnostic differs. Run with --write.\n" + part.errors);
            }
        } else if (shown !== null) {
            output.push("\n", shown.text);
        }
        i += shown === null ? 0 : 2;
    }
    const updated = output.join("");
    if (write && updated !== text) {
        writeFileSync(path, updated);
    }
}
