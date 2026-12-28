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

function bounded(value, path) {
    if (!Number.isSafeInteger(value) || value > 0xffffffff) throw Error(path + " size exceeds UInt32");
    return value;
}

function record(shape, path, owner) {
    const aliases = shape.aliases.filter(item => item.module === owner);
    const alias = aliases.length === 1 ? aliases[0] : shape.aliases.length === 1 ? shape.aliases[0] : null;
    if (!alias) throw Error(path + " has no unique public record name");
    let width = 0;
    const fields = shape.parts.map(part => {
        if (part.restricted || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(part.name)) {
            throw Error(path + "." + part.name + " missing public accessor");
        }
        const value = layout(part.shape, path + "." + part.name, owner);
        const offset = width;
        width = width === null || value.width === null ? null : bounded(width + value.width, path);
        return { name: part.name, value, offset };
    });
    return { kind: "record", label: alias.name, fields, width, span: true };
}

function optional(shape, path, owner) {
    const none = shape.parts.findIndex(part => part.shape.family === "null");
    if (none < 0 || shape.parts.length !== 2) throw Error(path + " needs checked variant bindings for " + shape.label);
    const some = 1 - none;
    const item = layout(shape.parts[some].shape, path + ".some", owner);
    const width = item.width === null ? null : bounded(item.width + 4, path);
    return { kind: "optional", item, none, some, width, span: true, label: item.label + " | null" };
}

function layout(shape, path, owner) {
    const kind = shape.family;
    if (scalars.has(kind)) {
        const [width, rs] = scalars.get(kind);
        return { kind, width, rs, label: kind, span: false };
    }
    if (kind === "void") return { kind, width: 0, label: kind };
    if (kind === "string") return { kind, span: true, width: null, label: kind };
    if (kind === "union") return optional(shape, path, owner);
    if (kind === "record") return record(shape, path, owner);
    if (kind === "list" || kind === "slice" || kind === "fixed") {
        const item = layout(shape.parts[0].shape, path + "[]", owner);
        if (kind !== "fixed" && item.kind === "uint8") {
            return { kind: "bytes", span: true, width: null, label: shape.label };
        }
        if (kind === "slice") throw Error(path + " missing borrowed element layout");
        if (kind === "fixed" && shape.extent === null) throw Error(path + " has open extent");
        const extent = kind === "fixed" ? shape.extent : null;
        const width = extent === null || item.width === null ? null : bounded(item.width * extent, path);
        const label = (item.kind === "optional" ? "(" + item.label + ")" : item.label) + "[" + (extent ?? "") + "]";
        return { kind, item, extent, width, span: true, label };
    }
    throw Error(path + " missing transfer for " + shape.label);
}

function readOption(arg) {
    const { item, id, width, none, some } = arg;
    const t = item.kind === "boolean" ? "bool" : item.rs;
    if (!t || arg.rust !== "Option<" + t + ">") throw Error(arg.name + " missing optional argument binding");
    const payload = id + "[4..]";
    const scalar = t === "bool" ? "match " + id + "[4] { 0 => false, 1 => true, _ => return Err(BAD) }" :
        t + "::from_le_bytes(" + payload + ".try_into().map_err(|_| BAD)?)";
    return "{ if " + id + ".len() != " + width + " { return Err(BAD); } " +
        "match u32::from_le_bytes(" + id + "[..4].try_into().map_err(|_| BAD)?) { " +
        none + " if " + payload + ".iter().all(|x| *x == 0) => None, " +
        some + " => Some(" + scalar + "), _ => return Err(BAD) } }";
}

function value(arg, name) {
    if (arg.kind === "boolean") return "match " + name + " { 0 => false, 1 => true, _ => return Err(BAD) }";
    if (arg.kind === "string") return "std::str::from_utf8(" + name + ").map_err(|_| BAD)?";
    return name;
}

function rustArgument(arg) {
    const name = arg.id;
    if (arg.kind === "optional") return readOption(arg);
    const expr = value(arg, name);
    const t = arg.rust.replace(/^& +/, "&");
    if (arg.kind === "string") {
        if (t === "&str") return expr;
        if (t === "tsonic_runtime::Text" || t === "&tsonic_runtime::Text") {
            return (t.startsWith("&") ? "&" : "") + "tsonic_runtime::Text::from(" + expr + ")";
        }
    } else if (arg.kind === "bytes") {
        if (arg.mode === "mut") {
            if (arg.shape.family !== "slice" || t.replaceAll(" ", "") !== "&mut[u8]") throw Error(arg.name + " unproved exclusive byte span");
            return name;
        }
        if (t === "&[u8]") return expr;
        if (t === "Vec<u8>" || t === "&Vec<u8>") return (t.startsWith("&") ? "&" : "") + name + ".to_vec()";
    } else if (t === (arg.kind === "boolean" ? "bool" : arg.rs)) return expr;
    throw Error(arg.name + " unsupported emitted argument " + t);
}

export function lower(row) {
    const owner = row.parts.join(".");
    const inputs = row.inputs.map((part, i) => {
        const arg = { ...part, ...layout(part.shape, part.name, owner), id: "a" + i };
        if (arg.mode === "mut" && arg.kind !== "bytes") throw Error(part.name + " non-byte mutable input");
        return { ...arg, expression: rustArgument(arg) };
    });
    const result = layout(row.result, "result", owner);
    return { ...row, inputs, result, shape: row.result, capacity: Math.max(24, result.width ?? 0) };
}
