import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// The index emits these names as strict module bindings. A namespace
// with a then function would also change the result of import().
const forbidden = new Set(
    (
        "arguments await break case catch class const continue debugger default delete do else enum eval export extends " +
        "false finally for function if implements import in instanceof interface let new null package private protected " +
        "public return static super switch then this throw true try typeof var void while with yield"
    ).split(" "),
);

// Validate the entire selection before loading its first module. The pinned
// seed has Direct entries. A new writer can also pass its builder by location.
// The pinned compiler writes a flat graph. Subsequent stages can use
// package folders. Validate before joining to the output or import root.
export function compilerModule(path) {
    if (typeof path !== "string" || /[\\:\x00-\x1f\x7f]/u.test(path)) {
        return false;
    }
    if (/^module[0-9]+\.mjs$/.test(path)) {
        return true;
    }
    const parts = path.split("/");
    return (
        parts.length > 1 &&
        parts[0] !== "platform" &&
        parts.at(-1).length > 4 &&
        path.endsWith(".mjs") &&
        parts.every(part => part !== "" && part !== "." && part !== "..")
    );
}

export function compilerEntries(rows, locations = false) {
    if (!Array.isArray(rows)) {
        throw Error("Missing compiler entries");
    }
    const seen = new Set();
    for (const row of rows) {
        const { module, name, parameters, result } = row ?? {};
        if (
            !compilerModule(module) ||
            typeof name !== "string" ||
            !/^[A-Za-z_]\w*$/.test(name) ||
            forbidden.has(name) ||
            seen.has(name)
        ) {
            throw Error("Invalid compiler export " + name);
        }
        seen.add(name);
        if (
            result !== "Direct" ||
            !Array.isArray(parameters) ||
            parameters.some((p, i) => p !== "Direct" && !(locations && i === 0 && p === "Location"))
        ) {
            throw Error("Unexpected compiler entry convention " + name);
        }
    }
    return rows;
}

export async function loadCompiler(directory, field = "entries") {
    const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"));
    if (field !== "entries" && field !== "exports") {
        throw Error("Unknown compiler manifest");
    }
    const api = Object.create(null);
    for (const { module, name, parameters } of compilerEntries(manifest[field], field === "exports")) {
        const unit = await import(pathToFileURL(join(directory, module)));
        const fn = unit[name];
        if (!Object.hasOwn(unit, name) || typeof fn !== "function") {
            throw Error("Invalid compiler export " + name);
        }
        api[name] =
            parameters[0] === "Location"
                ? function (builder, ...rest) {
                      return fn(arguments, 0, ...rest);
                  }
                : fn;
    }
    return api;
}
