import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// The compiler API takes a builder by object. Its compiled Change parameter
// addresses the caller's argument slot. Other entries already match the API.
function* functions(entries) {
    const seen = new Set();
    for (const { module, name, parameters, result } of entries) {
        if (!/^module[0-9]+\.mjs$/.test(module) || !/^[A-Za-z_]\w*$/.test(name) || seen.has(name)) {
            throw new Error("Invalid compiler export " + name);
        }
        seen.add(name);
        if (
            result !== "Direct" ||
            !Array.isArray(parameters) ||
            parameters.some((p, i) => p !== "Direct" && !(i === 0 && p === "Location"))
        ) {
            throw new Error("Unexpected compiler entry convention " + name);
        }
        yield { module, name, location: parameters[0] === "Location" };
    }
}

export function compilerIndex(entries) {
    let text = "";
    for (const { module, name, location } of functions(entries)) {
        if (name === "main") {
            continue;
        }
        const from = `from "./compiler/${module}";\n`;
        if (!location) {
            text += `export { ${name} } ${from}`;
        } else {
            text += `import { ${name} as $${name} } ${from}`;
            text += `export function ${name}(builder, ...rest) { return $${name}(arguments, 0, ...rest); }\n`;
        }
    }
    return text;
}

export async function loadCompiler(directory) {
    const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"));
    const api = Object.create(null);
    for (const { module, name, location } of functions(manifest.exports)) {
        const unit = await import(pathToFileURL(join(directory, module)));
        const fn = unit[name];
        if (typeof fn !== "function") {
            throw new Error("Invalid compiler export " + name);
        }
        api[name] = location
            ? function (builder, ...rest) {
                  return fn(arguments, 0, ...rest);
              }
            : fn;
    }
    return api;
}
