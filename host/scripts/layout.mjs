// One table determines all foreign parameter widths and fixed success lengths.
const scalars = new Map([
    ["boolean", [1, "u8"]],
    ["int8", [1, "i8"]],
    ["uint8", [1, "u8"]],
    ["int16", [2, "i16"]],
    ["uint16", [2, "u16"]],
    ["int32", [4, "i32"]],
    ["uint32", [4, "u32"]],
    ["int64", [8, "i64"]],
    ["uint64", [8, "u64"]],
    ["float32", [4, "f32"]],
    ["float64", [8, "f64"]]
]);

function layout(shape, path) {
    const kind = shape.family;
    if (scalars.has(kind)) {
        const [width, rs] = scalars.get(kind);
        return { kind, width, rs, span: false };
    }
    if (kind === "void") return { kind, width: 0 };
    if (kind === "string") return { kind, span: true, width: null };
    if ((kind === "list" || kind === "slice") && shape.parts[0].shape.family === "uint8") {
        return { kind: "bytes", span: true, width: null };
    }
    throw Error(path + " missing transfer for " + shape.label);
}

function value(arg, name) {
    if (arg.kind === "boolean") return "match " + name + " { 0 => false, 1 => true, _ => return Err(BAD) }";
    if (arg.kind === "string") return "std::str::from_utf8(" + name + ").map_err(|_| BAD)?";
    return name;
}

function rustArgument(arg) {
    const name = arg.id;
    const expr = value(arg, name);
    const t = arg.rust.replace(/^& +/, "&");
    if (arg.kind === "string") {
        if (t === "&str") return expr;
        if (t === "tsonic_runtime::Text" || t === "&tsonic_runtime::Text") {
            return (t.startsWith("&") ? "&" : "") + "tsonic_runtime::Text::from(" + expr + ")";
        }
    } else if (arg.kind === "bytes") {
        if (arg.mode === "mut") {
            if (arg.shape.family !== "slice" || t.replaceAll(" ", "") !== "&mut[u8]" ||
                arg.writes?.join(",") !== "contents,none") throw Error(arg.name + " unproved exclusive byte span");
            return name;
        }
        if (t === "&[u8]") return expr;
        if (t === "Vec<u8>" || t === "&Vec<u8>") return (t.startsWith("&") ? "&" : "") + name + ".to_vec()";
    } else if (t === (arg.kind === "boolean" ? "bool" : arg.rs)) return expr;
    throw Error(arg.name + " unsupported emitted argument " + t);
}

export function lower(row) {
    const inputs = row.inputs.map((part, i) => {
        const arg = { ...part, ...layout(part.shape, part.name), id: "a" + i };
        if (arg.mode === "mut" && arg.kind !== "bytes") throw Error(part.name + " non-byte mutable input");
        return { ...arg, expression: rustArgument(arg) };
    });
    const result = { ...layout(row.result, "result"), label: row.result.label };
    return { ...row, inputs, result, capacity: Math.max(24, result.width ?? 0) };
}
