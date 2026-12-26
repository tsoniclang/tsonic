import assert from "node:assert/strict";

// Read the concrete Rust signature. No reference to a shared compiler type
// is necessary in the client, which sees only the generated public API.
function signature(project, name) {
    const entry = project.manifest.exports.find(row => row.name === name);
    assert.ok(entry, name);
    const root = project.files.find(file => file.path === "lib.rs").text;
    const alias = root.split("\n").find(line => line.endsWith(" as " + entry.symbol + ";"));
    const [, module, routine] = alias.match(/^pub use (\w+)::(\w+) as /);
    const path = root.split("\n").find(line => line.endsWith(" mod " + module + ";")).split('"')[1];
    const text = project.files.find(file => file.path === path).text;
    const head = text.split("\n").find(line => line.startsWith("pub fn " + routine + "("));
    const [, argumentsText] = head.match(/^pub fn \w+\((.*?)\) -> /);
    const types = argumentsText ? argumentsText.split(", ").map(arg => arg.split(": ")[1]) : [];
    return { ...entry, types };
}

function string(text) {
    return '"' + Array.from(text, ch => "\\u{" + ch.codePointAt(0).toString(16) + "}").join("") + '"';
}

function literal(value, type) {
    const loan = type.match(/^(&mut |& )(.*)$/);
    if (loan) return loan[1] + literal(value, loan[2]);
    if (type === "tsonic_runtime::Text") return "tsonic_runtime::Text::literal(" + string(value) + ")";
    if (type === "bool") return String(value);
    if (type.startsWith("Option<")) return value === null ? "None" : "Some(" + literal(value, type.slice(7, -1)) + ")";
    const fixed = type.match(/^\[(.+); (\d+)\]$/);
    if (fixed) {
        assert.equal(value.length, Number(fixed[2]));
        return "[" + value.map(v => literal(v, fixed[1])).join(", ") + "]";
    }
    if (type.startsWith("Vec<")) return "vec![" + value.map(v => literal(v, type.slice(4, -1))).join(", ") + "]";
    if (/^[iu](8|16|32|64)$/.test(type)) return String(value.integer ?? value) + type;
    if (type === "f32" || type === "f64" || /^tsonic_runtime::B?F16$/.test(type)) {
        const number = Number(value.float ?? value);
        const source = Number.isNaN(number) ? "f64::NAN" : number === Infinity ? "f64::INFINITY" :
            number === -Infinity ? "f64::NEG_INFINITY" : Object.is(number, -0) ? "-0.0f64" : String(number) + "f64";
        return type.startsWith("f") ? "(" + source + " as " + type + ")" : type + "::from(" + source + ")";
    }
    throw new Error("No Rust test input for " + type);
}

export function invocation(project, call) {
    const entry = signature(project, call.call);
    const values = call.with ?? [];
    assert.equal(values.length, entry.types.length);
    const run = entry.symbol + "(" + values.map((v, i) => literal(v, entry.types[i])).join(", ") + ")";
    if (!entry.fails) return "    answer(" + run + ");";
    return "    match " + run + " { Ok(value) => answer(value), Err(error) => failed(error) }";
}
