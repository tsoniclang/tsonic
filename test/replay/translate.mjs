// A case of 0.2.0 as the command takes it now. The files of the cases stay as they were recorded.
import { program } from "../../command/reader.mjs";
import { settingsOf } from "../support/project.mjs";
import { respelled, respelledScript } from "./spelling.mjs";

const { namesOf } = await import(new URL("statements.mjs", import.meta.resolve("@tsonic/host/build")));

// The settings of the package in place of the arguments. They name no source but the root.
function settingsFrom(words) {
    const at = words.findIndex(word => word === "--app" || word === "--library"), names = [];
    for (let next = at + 2; words[next] === "--export"; next += 2) names.push(words[next + 1]);
    return settingsOf({ root: words[at + 1], names: words[at] === "--library" ? names : undefined, worker: words.includes("--worker") });
}

// 0.2.0 gave the backend's places as offsets, and the command gives lines and columns.
function placed(diagnostic, files) {
    const row = ["JS_ROOT", "JS_NAME", "JS_ENTRY"].includes(diagnostic.code) ? { ...diagnostic, code: "JS_EXPORT" } : diagnostic;
    const [, path, start] = /^(.*)@(\d+)$/.exec(row.place ?? "") ?? [];
    if (path === undefined) return row;
    const lines = files[path].slice(0, Number(start)).split("\n");
    return { ...row, place: path + ":" + lines.length + ":" + (lines.at(-1).length + 1) };
}

const rowsOf = (files, name, field) => files[name] === undefined ? [] : JSON.parse(files[name])[field];
const stem = source => source.replace(/\.ts$/, "");

// The functions of a module without a body: their rules, and a native file that has them from the file of the providers.
function named(module, bindings) {
    const rows = bindings.filter(row => row.source === module.source), name = stem(module.source), added = {};
    added[name + ".rules.json"] = JSON.stringify(Object.fromEntries(namesOf(module).named.map(({ name, facts }) => [name, facts])));
    const file = rows[0]?.specifier.replace(/^\.\.\//, "./");
    if (rows.length > 0 && file !== "./" + name + ".mjs") added[name + ".mjs"] = "export { " + rows.map(row => row.symbol).join(", ") + ' } from "' + file + '";\n';
    return added;
}

function bindingOf({ source, symbol }) {
    return { id: "project/" + source + "#" + symbol, name: symbol, specifier: "../" + stem(source) + ".mjs" };
}

const spelled = ([name, text]) => [name, typeof text !== "string" ? text : name.endsWith(".ts") ? respelled(text) : name.endsWith(".mjs") ? respelledScript(text) : text];

export function translated({ arguments: words, files, runs, recorded }) {
    const modules = rowsOf(files, "contracts.json", "modules"), bindings = rowsOf(files, "providers.json", "bindings");
    const { "contracts.json": _, "providers.json": __, ...others } = files;
    let result = recorded;
    if (recorded?.manifest !== undefined) {
        const { entries, bindings, launcher, ...header } = recorded.manifest;
        result = { ...recorded, manifest: { target: "js", program: program(), ...header, start: launcher, exports: launcher === null
            ? entries.map(row => ({ ...row, types: row.module.replace(/\.mjs$/, ".d.ts") })) : entries, bindings: bindings.map(bindingOf) } };
    }
    if (recorded?.diagnostics !== undefined) result = { ...recorded, diagnostics: recorded.diagnostics.map(row => placed(row, files)) };
    // Without providers a module has no native file, also if the case has a file with that name.
    for (const { source } of modules) if (!bindings.some(row => row.source === source)) delete others[stem(source) + ".mjs"];
    const all = Object.assign(others, ...modules.map(module => named(module, bindings)));
    all["tsonic.json"] = JSON.stringify(settingsFrom(words));
    const count = words.indexOf("--diagnostics");
    return { arguments: ["build", ...count === -1 ? [] : words.slice(count, count + 2)], files: Object.fromEntries(Object.entries(all).map(spelled)), runs, recorded: result };
}
