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
    if (type === "str" || (loan && loan[2] === "str")) {
        return string(value);
    }
    if (loan) {
        const inner = literal(value, loan[2]);
        return "&" + (loan[1] ?? "") + (loan[2] === "f32" ? "(" + inner + ")" : inner);
    }
    if (type === "String") {
        return "String::from(" + string(value) + ")";
    }
    if (type === "bool") {
        return String(value);
    }
    if (type.startsWith("Option<")) {
        return value === null ? "None" : "Some(" + literal(value, type.slice(7, -1)) + ")";
    }
    if (type.startsWith("tsonic_runtime::Empty<")) {
        assert.deepEqual(value, []);
        return "tsonic_runtime::Empty::new()";
    }
    const fixed = type.match(/^\[(.+); (\d+)\]$/);
    if (fixed) {
        assert.equal(value.length, Number(fixed[2]));
        return "[" + value.map(v => literal(v, fixed[1])).join(", ") + "]";
    }
    if (type.startsWith("Vec<")) {
        return "vec![" + value.map(v => literal(v, type.slice(4, -1))).join(", ") + "]";
    }
    if (/^[iu](8|16|32|64)$/.test(type)) {
        return String(value.integer ?? value) + type;
    }
    if (type === "f32" || type === "f64" || /^tsonic_runtime::B?F16$/.test(type)) {
        const number = Number(value.float ?? value);
        const source = Number.isNaN(number)
            ? "f64::NAN"
            : number === Infinity
              ? "f64::INFINITY"
              : number === -Infinity
                ? "f64::NEG_INFINITY"
                : Object.is(number, -0)
                  ? "-0.0f64"
                  : String(number) + "f64";
        if (type === "f64") {
            return source;
        }
        return type === "f32" ? source + " as f32" : type + "::from(" + source + ")";
    }
    throw new Error("No Rust test input for " + type);
}

const scalar = /^(?:[iu](?:8|16|32|64)|bool|f32|f64|tsonic_runtime::B?F16|String|str)$/;

export function resultAnswers(project) {
    const variants = project.files.flatMap(file => file.variants);
    // The invocation has no expected answer. An error-only program can
    // still have a nominal success type, including inside Task or Owned.
    const implementations = project.manifest.types
        .filter(row => row.category === "class")
        .map(
            row =>
                "impl Answer for crate::types::" +
                row.name +
                ' { fn json(&self) -> String { panic!("class result needs a public projection") } }',
        );
    for (const [type, arms] of Map.groupBy(variants, row => row.owner)) {
        if (!arms.every(arm => scalar.test(arm.payload))) {
            continue;
        }
        const cases = arms.map(arm => "Self::" + arm.name + "(item) => item.json(),");
        implementations.push(
            "impl Answer for " + type + " { fn json(&self) -> String { match self { " + cases.join(" ") + " } } }",
        );
    }
    return implementations.join("\n") + "\n";
}

function compatible(value, type) {
    if (!scalar.test(type)) {
        return false;
    }
    if (typeof value === "string") {
        return type === "String" || type === "str";
    }
    if (typeof value === "boolean") {
        return type === "bool";
    }
    return type !== "String" && type !== "str" && type !== "bool";
}

function input(project, locals, value, type) {
    const borrowed = type.match(/^tsonic_runtime::Borrowed<'_, (.+)>$/);
    if (borrowed) {
        const inner = input(project, locals, value, borrowed[1]);
        return "tsonic_runtime::Borrowed::bind(" + inner + ")";
    }
    if (type.startsWith("Option<")) {
        if (value === null) {
            return "None";
        }
        return "Some(" + input(project, locals, value, type.slice(7, -1)) + ")";
    }
    const owner = type.replace(/<'_>$/, "");
    const arms = project.files.flatMap(file => file.variants).filter(row => row.owner === owner);
    if (arms.length === 0) {
        return literal(value, type);
    }
    const matches = arms.filter(row => compatible(value, row.payload.replace(/^&\s*/, "")));
    assert.equal(matches.length, 1, "Ambiguous or missing input arm in " + type);
    const [arm] = matches;
    const loan = arm.payload.match(/^&\s*(.+)$/);
    let payload = literal(value, loan ? loan[1] : arm.payload);
    if (loan && loan[1] !== "str") {
        // The provider outlives both the invocation and the result observation.
        const name = "provider_" + locals.length;
        locals.push("let " + name + " = " + payload + ";");
        payload = "&" + name;
    }
    return owner + "::" + arm.name + "(" + payload + ")";
}

export function invocation(project, call) {
    const entry = signature(project, call.call);
    const values = call.with ?? [];
    const locals = [];
    const inputs = values.map((v, i) => input(project, locals, v, entry.types[i]));
    if (project.frame && entry.types.at(-1) === "& crate::tsonic_types::Executor") {
        inputs.push("&crate::case_driver::Executor");
    }
    assert.equal(inputs.length, entry.types.length);
    const run = "crate::" + entry.symbol + "(" + inputs.join(", ") + ")";
    const result = entry.fails ? run : "Ok(" + run + ")";
    const task = entry.fails ? run + "?" : run;
    const handle = entry.task ? task + ".transfer()" : task;
    const waits = entry.task || entry.waits;
    const action = waits
        ? "use tsonic_runtime::task::Delivery::*; match " +
          handle +
          ".wait().await { Delivered(value) => Ok(value), Failed(e) => Err(e), Closed(_) => unreachable!() }"
        : result;
    const future = "async { " + action + " }";
    const entered = project.frame || waits ? "crate::case_driver::finish(" + future + ")" : result;
    return (
        locals.join("\n") + "\n    match " + entered + " { Ok(value) => answer(value), Err(error) => failed(error) }"
    );
}
