// The reader of patterns, which a program with `new RegExp` contains: `src/patterns` of the shared compiler, compiled by this compiler
// into one file of the runtime.
import { posix } from "node:path";
import { commandSources, compilerImports, onMojo } from "./command-package.mjs";

const instance = "tsonic";
const start = "frontend/patterns/start.ts", text = `import { is } from "../platform/core";
import { readFlags } from "./flags";
import { PatternMistake } from "./pattern";
import { readPattern } from "./reader";

// What is wrong with a pattern and its flags, or null.
export function patternMistake(text: string, flags: string): string | null {
    const found = readPattern(text);
    if (found !== null) return found.reason;
    const set = readFlags(flags);
    return is<PatternMistake>(set) ? set.reason : null;
}
`;

function checked(api, sources) {
    const project = api.createProject(false), paths = new Set([start]);
    api.limitSource(project, 4096, 64 * 1024 * 1024, 4_000_000, 200);
    api.limitAnalysis(project, 512, 500_000_000, 100_000);
    api.limitEvaluation(project, 10_000_000, 256, 32 * 1024 * 1024);
    const file = "tsonic.json", list = JSON.stringify(compilerImports);
    api.beginAutoImports(project, instance, file, 0, list.length);
    let offset = 1;
    for (const name of compilerImports) {
        const end = offset + JSON.stringify(name).length;
        api.useAmbient(project, instance, name, file, offset, end);
        offset = end + 1;
    }
    for (const path of paths) {
        const { text, rules } = sources.get(path);
        api.addModule(project, instance, path, Buffer.from(text));
        for (const [, name] of text.matchAll(/ from "(\.[^"]+?)(?:\.js)?";$/gm)) paths.add(posix.join(posix.dirname(path), name) + ".ts");
        if (rules === null) continue;
        api.nameItems(project, instance, path, text);
        for (const [name, { fails, requires, thread, inputs }] of Object.entries(rules)) {
            const id = path + "#" + name;
            api.nameItem(project, name, id);
            api.stateFact(project, id, "whole", 0, "fails", fails ? "yes" : "no");
            api.stateRequires(project, id, "whole", 0, requires, null);
            api.stateThread(project, id, thread, 0);
            if (inputs.some(input => Object.keys(input).length > 0)) throw new Error("A fact of an input that nobody states: " + id);
        }
    }
    api.addRoot(project, instance, start);
    const { program, issue, limit, diagnostics } = api.checkSource(project);
    if (program === null) throw new Error(JSON.stringify([issue, limit, diagnostics], null, 1));
    return program;
}

// A class of the program can be called like a type of Mojo. In its own file the type of Mojo has another name then. In one file for all
// it is the class.
function distinct(texts) {
    const renamed = /^from std\.\S+ import (\w+) as (\w+)\n/gm, taken = new Set(texts.flatMap(([, text]) => [...text.matchAll(renamed)].map(([, name]) => name)));
    const word = name => new RegExp(`\\b${name}\\b`, "g");
    return texts.map(([path, text]) => {
        const natives = [...text.matchAll(renamed)];
        let result = text.replace(renamed, "");
        for (const name of taken) {
            const own = natives.some(row => row[1] === name) || new RegExp(`^from tsonic_(?:types|program\\S*) import ${name}$`, "m").test(text);
            if (own) result = result.replace(word(name), name + "Class");
        }
        for (const [, name, other] of natives) result = result.replace(word(other), name);
        return [path, result];
    });
}

// One file from the files of the output and the native files behind them. Mojo needs no order of the declarations, and functions with
// the same name and other inputs can stand beside each other.
function joined(texts) {
    const names = new Map(), imports = new Set(), bodies = [];
    for (const [path, text] of distinct(texts)) {
        const own = [];
        for (const line of text.split("\n")) {
            const [, name] = /^(def .*|(?:struct|comptime|trait) \w+)/.exec(line) ?? [];
            if (name !== undefined && names.has(name) && names.get(name) !== path) throw new Error(`Two files have ${name}: ${names.get(name)} and ${path}`);
            if (name !== undefined) names.set(name, path);
            if (!/^(from|import) /.test(line)) own.push(line);
            else if (!/^from tsonic_(program|types|native)\b/.test(line)) imports.add(line.replace(/^from tsonic_runtime\./, "from ."));
        }
        bodies.push(own.join("\n").trim());
    }
    return `# The reader of patterns of the shared compiler, compiled by this one.\n\n${[...imports].sort().join("\n")}\n\n\n${bodies.filter(body => body !== "").join("\n\n\n")}\n`;
}

// The text of `pattern_reader.mojo`.
export async function patternReader(api) {
    const sources = await commandSources();
    await onMojo(sources);
    sources.set(start, { text, rules: null });
    const program = checked(api, sources), options = api.createOptions();
    api.programEntries(program).forEach((_, position) => api.selectEntry(options, position));
    const { project, diagnostic } = api.emitMojo(program, options);
    if (diagnostic !== null) throw new Error(diagnostic.code + " " + diagnostic.message);
    const texts = project.files.filter(({ path }) => path.endsWith(".mojo")).map(({ path, text }) => [path, text]);
    return joined(texts);
}
