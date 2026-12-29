import { ownerCount } from "./pending.mjs";
import { resourceInput } from "./resources.mjs";
import { decodedInput } from "./input.mjs";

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
    ["float64", [8, "f64"]],
]);

function bounded(value, path) {
    if (!Number.isSafeInteger(value) || value > 0xffffffff) {
        throw Error(path + " size exceeds UInt32");
    }
    return value;
}

function publicBinding(shape, path, owner, category) {
    const aliases = shape.aliases.filter(item => item.module === owner.module);
    const alias = aliases.length === 1 ? aliases[0] : shape.aliases.length === 1 ? shape.aliases[0] : null;
    if (!alias) {
        throw Error(path + " has no unique public " + category + " name");
    }
    const publicTypes = owner.types.filter(item => {
        if ((item.category ?? item.kind) !== category) {
            return false;
        }
        return [item.name, ...item.aliases].some(
            name => name === alias.name || name === alias.module.replaceAll(".", "::") + "::" + alias.name,
        );
    });
    const [entry] = publicTypes;
    if (
        publicTypes.length !== 1 ||
        !/^(?:(?:r#)?[\p{ID_Start}_]\p{ID_Continue}*::)*(?:r#)?[\p{ID_Start}_]\p{ID_Continue}*$/u.test(entry.name) ||
        entry.parts.length !== shape.parts.length
    ) {
        throw Error(path + " lacks one emitted " + category + " " + alias.name);
    }
    return { label: alias.name, binding: "crate::types::" + entry.name, parts: entry.parts };
}

function record(shape, path, owner) {
    const entry = publicBinding(shape, path, owner, "record");
    let width = 0;
    const fields = shape.parts.map((part, i) => {
        if (
            part.restricted ||
            !entry.parts[i].startsWith(part.name + ": ") ||
            !/^[A-Za-z_][A-Za-z0-9_]*$/.test(part.name) ||
            /^(?:ts0_|(?:_|self|Self|super|crate)$)/.test(part.name)
        ) {
            throw Error(path + "." + part.name + " missing public accessor");
        }
        const value = layout(part.shape, path + "." + part.name, { ...owner, handle: false });
        const offset = width;
        width = width === null || value.width === null ? null : bounded(width + value.width, path);
        return { name: part.name, value, offset };
    });
    return { kind: "record", label: entry.label, binding: entry.binding, fields, width, span: true };
}

function union(shape, path, owner, none) {
    const entry = publicBinding(shape, path, owner, "union");
    const seen = new Set();
    let maximum = 0;
    const cases = shape.parts.map((part, tag) => {
        const variant = entry.parts[tag];
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(variant) || seen.has(variant)) {
            throw Error(path + " invalid public alternative at " + tag);
        }
        seen.add(variant);
        const value = tag === none ? null : layout(part.shape, path + ".case" + tag, { ...owner, handle: false });
        if (value) {
            maximum = maximum === null || value.width === null ? null : Math.max(maximum, value.width);
        }
        return { tag, value, variant: entry.binding + "::" + variant };
    });
    const width = maximum === null ? null : bounded(4 + maximum, path);
    for (const arm of cases) {
        arm.padding = maximum === null ? 0 : maximum - (arm.value?.width ?? 0);
    }
    return { kind: "union", span: true, binding: entry.binding, label: entry.label, width, none, cases };
}

function optional(shape, path, owner) {
    const none = shape.parts.findIndex(part => part.shape.family === "null");
    if (none < 0 || shape.parts.length !== 2) {
        return union(shape, path, owner, none);
    }
    const some = 1 - none;
    const item = layout(shape.parts[some].shape, path + ".some", { ...owner, handle: false });
    const width = item.width === null ? null : bounded(item.width + 4, path);
    return { kind: "optional", item, none, some, width, span: true, label: item.label + " | null" };
}

function layout(shape, path, owner) {
    return { ...describe(shape, path, owner), typeId: shape.id };
}

function describe(shape, path, owner) {
    const kind = shape.family;
    if (kind === "nominal" && owner.resources.has(shape.id)) {
        if (!owner.handle && !owner.result) {
            throw Error(path + " needs a guarded resource transfer");
        }
        const token = owner.resources.get(shape.id);
        if (owner.result && path !== "result" && !token.implicit) {
            throw Error(path + " needs a direct owned result");
        }
        return token;
    }
    if (scalars.has(kind)) {
        const [width, rs] = scalars.get(kind);
        return { kind, width, rs, label: kind, span: false };
    }
    if (kind === "void") {
        return { kind, width: 0, label: kind };
    }
    if (kind === "never" && path === "result" && owner.result) {
        return { kind, width: 0, label: kind };
    }
    if (kind === "string") {
        return { kind, span: true, width: null, label: kind };
    }
    if (kind === "union") {
        return optional(shape, path, owner);
    }
    if (kind === "record") {
        return record(shape, path, owner);
    }
    if (kind === "list" || kind === "slice" || kind === "fixed") {
        const item = layout(shape.parts[0].shape, path + "[]", { ...owner, handle: kind === "slice", slice: false });
        if (kind !== "fixed" && item.kind === "uint8") {
            return { kind: "bytes", span: true, width: null, label: shape.label };
        }
        if (kind === "slice" && !owner.slice) {
            throw Error(path + " nested or returned slice");
        }
        if (kind === "fixed" && shape.extent === null) {
            throw Error(path + " has open extent");
        }
        const extent = kind === "fixed" ? shape.extent : null;
        const width = extent === null || item.width === null ? null : bounded(item.width * extent, path);
        const label =
            kind === "slice"
                ? "Slice<" + item.label + ">"
                : (item.kind === "optional" ? "(" + item.label + ")" : item.label) + "[" + (extent ?? "") + "]";
        return { kind, item, extent, width, span: true, label };
    }
    throw Error(path + " missing transfer for " + shape.label);
}

function value(arg, name) {
    if (arg.kind === "boolean") {
        return "match " + name + " { 0 => false, 1 => true, _ => return Err(BAD) }";
    }
    if (arg.kind === "string") {
        return "std::str::from_utf8(" + name + ").map_err(|_| BAD)?";
    }
    return name;
}

function rustArgument(arg) {
    const name = arg.id;
    const expr = value(arg, name);
    const t = arg.rust.replace(/^& +/, "&");
    if (arg.kind === "string") {
        if (t === "&str") {
            return expr;
        }
        if (t === "tsonic_runtime::Text" || t === "&tsonic_runtime::Text") {
            return (t.startsWith("&") ? "&" : "") + "tsonic_runtime::Text::from(" + expr + ")";
        }
    } else if (arg.kind === "bytes") {
        if (arg.mode === "mut") {
            if (arg.shape.family !== "slice" || t.replaceAll(" ", "") !== "&mut[u8]") {
                throw Error(arg.name + " unproved exclusive byte span");
            }
            return name;
        }
        if (t === "&[u8]") {
            return expr;
        }
        if (t === "Vec<u8>" || t === "&Vec<u8>") {
            return (t.startsWith("&") ? "&" : "") + name + ".to_vec()";
        }
    } else if (t === (arg.kind === "boolean" ? "bool" : arg.rs)) {
        return expr;
    }
    throw Error(arg.name + " unsupported emitted argument " + t);
}

export function lower(row, types, resources = new Map()) {
    const owner = { module: row.parts.join("."), types, resources, handle: true };
    const inputs = row.inputs.map((part, i) => {
        const arg = {
            ...part,
            ...layout(part.shape, part.name, { ...owner, slice: part.shape.family === "slice" }),
            id: "a" + i,
        };
        if (arg.mode === "mut" && arg.kind !== "bytes") {
            throw Error(part.name + " non-byte mutable input");
        }
        if (arg.kind === "resource" || arg.item?.kind === "resource") {
            return { ...arg, ...resourceInput(row, arg) };
        }
        if (arg.span && !["bytes", "string"].includes(arg.kind)) {
            return { ...arg, ...decodedInput(arg) };
        }
        return { ...arg, expression: rustArgument(arg) };
    });
    const result = layout(row.result, "result", { ...owner, result: true });
    const count = result.kind === "resource" ? 0 : ownerCount(result);
    result.owners = result.width === null && count !== 0;
    result.fixedOwners = result.width === null ? 0 : count;
    const fallible = row.fails || inputs.some(arg => arg.kind === "resource" || arg.item?.kind === "resource");
    return { ...row, fallible, inputs, result, shape: row.result, capacity: Math.max(24, result.width ?? 0) };
}
