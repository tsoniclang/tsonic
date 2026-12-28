// One table determines all foreign parameter widths and fixed success lengths.
const scalars = new Map([
    ["boolean", [1, "u8", "byte", "UInt8"]],
    ["int8", [1, "i8", "sbyte", "Int8"]],
    ["uint8", [1, "u8", "byte", "UInt8"]],
    ["int16", [2, "i16", "short", "Int16"]],
    ["uint16", [2, "u16", "ushort", "UInt16"]],
    ["int32", [4, "i32", "int", "Int32"]],
    ["uint32", [4, "u32", "uint", "UInt32"]],
    ["int64", [8, "i64", "long", "Int64"]],
    ["uint64", [8, "u64", "ulong", "UInt64"]],
    ["float32", [4, "f32", "float", "Float32"]],
    ["float64", [8, "f64", "double", "Float64"]]
]);

function layout(shape, path) {
    const kind = shape.family;
    if (scalars.has(kind)) {
        const [width, rs, cs, mojo] = scalars.get(kind);
        return { kind, width, rs, cs, mojo, span: false };
    }
    if (kind === "void") return { kind, width: 0, cs: "void", mojo: "NoneType" };
    if (kind === "string") return { kind, span: true, width: null, cs: "string", mojo: "String" };
    if (kind === "list" && shape.parts[0].shape.family === "uint8") {
        return { kind: "bytes", span: true, width: null, cs: "byte[]", mojo: "List[UInt8]" };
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
        if (t === "&[u8]") return expr;
        if (t === "Vec<u8>" || t === "&Vec<u8>") return (t.startsWith("&") ? "&" : "") + name + ".to_vec()";
    } else if (t === (arg.kind === "boolean" ? "bool" : arg.rs)) return expr;
    throw Error(arg.name + " unsupported emitted argument " + t);
}

export function lower(row) {
    const inputs = row.inputs.map((part, i) => {
        const arg = { ...part, ...layout(part.shape, part.name), id: "a" + i };
        return { ...arg, expression: rustArgument(arg) };
    });
    const result = layout(row.result, "result");
    return { ...row, inputs, result, capacity: Math.max(24, result.width ?? 0) };
}
