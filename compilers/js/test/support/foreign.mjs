import { compile, sandbox, write } from "./project.mjs";

// The rules of a function that fails in no way and needs nothing. A test changes what it is about.
export const quiet = { fails: false, reenters: false, thread: "any", requires: "nothing" };
export const lent = { escapes: "no" };

// Write literal records with the names supplied by the fixture.
function literal(value) {
    if (Array.isArray(value)) {
        return "[" + value.map(literal).join(", ") + "]";
    }
    if (typeof value !== "object") {
        return JSON.stringify(value);
    }
    return (
        "{ " +
        Object.entries(value)
            .map(([key, field]) => key + ": " + literal(field))
            .join(", ") +
        " }"
    );
}

export const marker = facts => "native(" + literal(facts) + ")";

// Each fixture names the written parameters that need facts. A header can declare classes and their markers.
export function moduleOf(name, functions, header = "") {
    const lines = ['import { attr, native } from "lang:attributes";'];
    if (header) {
        lines.push(header);
    }
    for (const { declaration, rules, parameters = {} } of functions) {
        const inputs = Object.entries(parameters).map(([key, facts]) => key + ": " + marker(facts));
        const map = inputs.length ? ", { " + inputs.join(", ") + " }" : "";
        lines.push(
            "attr(" + marker({ ...quiet, ...rules }) + map + ");",
            "export declare function " + declaration + ";",
        );
    }
    return { [name + ".ts"]: lines.join("\n") + "\n" };
}

// Compiles a library that uses the functions of `foreign.ts`. `native` is the text of its native file. `prepare` adds what
// that file needs.
export function foreign(program, names, functions, { native = null, header, prepare, reject } = {}) {
    const files = { ...moduleOf("foreign", functions, header), "main.ts": program },
        cwd = sandbox(files);
    prepare?.(cwd);
    if (native !== null) {
        write(cwd, "foreign.mjs", native);
    }
    return compile(files, { cwd, names, reject });
}
