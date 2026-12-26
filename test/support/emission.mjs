import assert from "node:assert/strict";

function signature(project, name) {
    const entry = project.manifest.exports.find(row => row.name === name);
    assert.ok(entry, name);
    return entry;
}

function string(text) {
    return '"' + Array.from(text, ch => "\\u{" + ch.codePointAt(0).toString(16) + "}").join("") + '"';
}

function literal(value, type) {
    const loan = type.match(/^&(?:'a )?(mut )? *(.*)$/);
    if (loan) return "&" + (loan[1] ?? "") + literal(value, loan[2]);
    if (type === "tsonic_runtime::Text") return "tsonic_runtime::Text::literal(" + string(value) + ")";
    if (type === "bool") return String(value);
    if (type.startsWith("Option<")) return value === null ? "None" : "Some(" + literal(value, type.slice(7, -1)) + ")";
    if (type.startsWith("tsonic_runtime::Empty<")) {
        assert.deepEqual(value, []);
        return "tsonic_runtime::Empty::new()";
    }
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
    if (entry.waits) return "    match tsonic_runtime::start::finish(" + run + ") { Ok(value) => answer(value), Err(error) => failed(error) }";
    const result = entry.fails ? run : "Ok(" + run + ")";
    return "    match tsonic_runtime::start::enter(|| " + result + ") { Ok(value) => answer(value), Err(error) => failed(error) }";
}
