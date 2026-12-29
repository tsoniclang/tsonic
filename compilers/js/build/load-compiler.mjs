import { compilerEntries, loadCompiler as load } from "@tsonic/host/build";

// The package API passes a builder by object. Its first Location parameter
// addresses the argument slot of the exported JavaScript function.
export function compilerIndex(entries) {
    let text = "";
    for (const { module, name, parameters } of compilerEntries(entries, true)) {
        if (name === "main") {
            continue;
        }
        const from = `from "./compiler/${module}";\n`;
        if (parameters[0] !== "Location") {
            text += `export { ${name} } ${from}`;
        } else {
            text += `import { ${name} as $${name} } ${from}`;
            text += `export function ${name}(builder, ...rest) { return $${name}(arguments, 0, ...rest); }\n`;
        }
    }
    return text;
}

export function loadCompiler(directory) {
    return load(directory, "exports");
}
