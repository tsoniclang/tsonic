// Generate into the staged runtime, after the backend bootstrap. The source
// tree never contains a second copy of the shared grammar.
import { readFile, writeFile } from "node:fs/promises";
import { join, posix } from "node:path";

const instance = "tsonic";
const start = "frontend/patterns/start.ts";
const adapter = `import { is } from "../platform/core.js";
import { readFlags } from "./flags.js";
import { PatternMistake } from "./pattern.js";
import { readPattern } from "./reader.js";

export function patternMistake(text: string, flags: string): string | null {
    const problem = readPattern(text);
    if (problem !== null) return problem.reason;
    const options = readFlags(flags);
    return is<PatternMistake>(options) ? options.reason : null;
}
`;

const read = file => readFile(new URL("../platform/" + file, import.meta.url), "utf8");

async function sourcesOfReader() {
    const { commandSources } = await import("./command-package.mjs");
    const files = await commandSources();
    for (const name of ["choice", "core", "input", "list", "names", "strings", "unicode", "utf8", "words"]) {
        const path = "frontend/platform/" + name + ".ts";
        const rules = name === "strings" ? JSON.parse(await read("strings.rules.json")) : null;
        files.set(path, { text: await read(name + ".ts"), rules });
    }
    files.set(start, { text: adapter, rules: null });
    return files;
}

function programOf(api, files) {
    const source = api.createProject(false);
    api.limitSource(source, 4096, 64 * 1024 * 1024, 4_000_000, 200);
    api.limitAnalysis(source, 512, 500_000_000, 100_000);
    api.limitEvaluation(source, 10_000_000, 256, 32 * 1024 * 1024);
    const pending = new Set([start]);
    for (const path of pending) {
        const file = files.get(path);
        if (!file) throw new Error("Missing reader dependency " + path);
        const { text, rules } = file;
        api.addModule(source, instance, path, Buffer.from(text));
        for (const [, name] of text.matchAll(/ from "(\.[^"]+?)(?:\.js)?";$/gm)) {
            pending.add(posix.join(posix.dirname(path), name) + ".ts");
        }
        if (!rules) continue;
        api.nameItems(source, instance, path, text);
        for (const [name, rule] of Object.entries(rules)) {
            if (rule.reenters || rule.inputs.some(input => Object.keys(input).length)) {
                throw new Error("Unhandled effect on reader input " + name);
            }
            const identity = path + "#" + name;
            api.nameItem(source, name, identity);
            api.stateFact(source, identity, "whole", 0, "fails", rule.fails ? "yes" : "no");
            api.stateRequires(source, identity, "whole", 0, rule.requires, null);
            api.stateThread(source, identity, rule.thread, 0);
        }
    }
    api.addRoot(source, instance, start);
    const result = api.checkSource(source);
    if (!result.program) throw new Error(JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    return result.program;
}

function combine(project, native) {
    const parts = new Map(project.files.map(file => [file.path, file.text]));
    // The enclosing runtime already denies unsafe_op_in_unsafe_fn at its root.
    const root = parts.get("lib.rs")?.replace(/^#!\[deny\(unsafe_op_in_unsafe_fn\)\]$/m, "");
    if (!root) throw new Error("The pattern reader must be a library");
    parts.delete("lib.rs");
    // include! cannot carry crate attributes. Scope the emitted lint
    // settings to the generated modules and their entry wrapper.
    const lint = /^#!\[allow\(.*\)\]$/gm;
    const settings = [...root.matchAll(lint)]
        .map(([attribute]) => attribute.replace("#!", "#")).join("\n") + "\n";
    const modules = root.replace(lint, "")
        .replace(/^pub fn /gm, () => settings + "pub fn ")
        .replace(/^#\[path = "([^"]+)"\] mod (\w+);$/gm, (_, path, name) => {
            const text = parts.get(path);
            if (!text) throw new Error("Missing generated module " + path);
            parts.delete(path);
            return settings + "mod " + name + " {\n" + text + "\n}";
        });
    if (parts.size) throw new Error("Unlinked reader files " + [...parts.keys()].join(", "));
    const [entry] = project.manifest.exports;
    if (entry?.name !== "patternMistake" || entry.waits) throw new Error("Unexpected reader signature");
    return "#[allow(dead_code)]\nmod pattern_native {\n" + native + "\n}\n" + modules +
        "\npub(crate) fn pattern_mistake(text: &Text, flags: &Text) -> Result<Option<Text>, Failure> {\n    " +
        (entry.fails ? entry.symbol + "(text, flags)" : "Ok(" + entry.symbol + "(text, flags))") + "\n}\n";
}

export async function patternReader(api, stagedRuntime) {
    const program = programOf(api, await sourcesOfReader());
    const options = api.createOptions();
    options.modulePrefix = "ts0_reader_";
    api.programEntries(program).forEach((_, index) => api.selectEntry(options, index));
    const rules = JSON.parse(await read("strings.rules.json"));
    for (const site of api.externals(program)) {
        const name = site.name;
        if (site.id !== "frontend/platform/strings.ts#" + name || !Object.hasOwn(rules, name)) {
            throw new Error("Unexpected reader dependency " + site.id);
        }
        api.linkFunction(options, site.id, "crate::pattern_native::" + name);
        for (let i = 0; i <= site.inputs.length; i++) api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
    }
    const { project, diagnostic } = api.emitRust(program, options);
    if (diagnostic) throw new Error(JSON.stringify(diagnostic));
    const output = combine(project, await read("strings.rs"));
    await writeFile(join(stagedRuntime, "pattern_reader.rs"), output);
}

// A staging directory has its own copy of the runtime. Never edit lib.rs
// in the checkout. The generated modules refer to the same runtime crate.
export async function stageRuntime(api, output) {
    const { cp, mkdir } = await import("node:fs/promises");
    const original = new URL("../runtime/", import.meta.url);
    await mkdir(output, { recursive: true });
    await cp(original, output, {
        recursive: true,
        filter: name => !["target", "Cargo.lock"].includes(posix.basename(name)),
    });
    await patternReader(api, output);
    const root = await readFile(new URL("lib.rs", original), "utf8");
    await writeFile(join(output, "lib.rs"), stagedRoot(root));
}

// The archive checker uses the same root without loading the compiler.
export function stagedRoot(root) {
    return root + `
#[cfg(not(test))]
#[path = "text/pattern_create.rs"]
mod pattern_create;
extern crate self as tsonic_runtime;
include!("pattern_reader.rs");

pub fn create_pattern(text: &Text, flags: &Text, site: &'static str) -> Result<pattern::RegExp, Failure> {
    pattern_create::checked(text, flags, site, pattern_mistake)
}
`;
}
