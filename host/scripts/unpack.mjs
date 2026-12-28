import { expression, zeroed } from "./fixed.mjs";

const packed = new Set(["record", "optional", "fixed", "list"]);

export function packOption(input, lines) {
    const { id, item, name, width, none, some } = input;
    const buffer = id + "Bytes";
    lines.push(zeroed(width).replace("reply", buffer), "if (" + name + " === null) {",
        "    " + buffer + "[0] = " + none + ";", "} else {", "    " + buffer + "[0] = " + some + ";");
    if (item.kind === "boolean") lines.push("    " + buffer + "[4] = " + name + " ? 1 : 0;");
    else {
        const bits = id + "Word";
        let cast = "uint64(" + name + ")";
        if (item.kind.startsWith("int")) {
            cast = name + " < 0 ? 0xffffffffffffffff - uint64(-1 - int64(" + name + ")) : " + cast;
        }
        if (item.kind.startsWith("float")) cast = "uint64(bitsOf" + item.kind.slice(5) + "(" + name + "))";
        lines.push("    const " + bits + ": uint64 = " + cast + ";",
            "    for (let i: uint32 = 0; i < " + item.width + "; i += 1) {",
            "        " + buffer + "[4 + i] = uint8((" + bits + " >> (i * 8)) & 255);", "    }");
    }
    lines.push("}");
    return [buffer + ".slice(0)", String(width)];
}

function next(type) {
    switch (type.kind) {
        case "string": return "reader.text()";
        case "bytes": return "reader.bytes()";
        case "boolean": return "reader.flag()";
        case "int64": return "reader.signed(8)";
        case "uint64": return "reader.unsigned(8)";
        case "float32": return "floatOf32(uint32(reader.unsigned(4)))";
        case "float64": return "floatOf64(reader.unsigned(8))";
        default: {
            const read = type.kind.startsWith("int") ? "signed" : "unsigned";
            return type.kind + "(reader." + read + "(" + type.width + "))";
        }
    }
}

function one(type, context, fixed, offset) {
    if (!packed.has(type.kind)) return fixed ? expression(type, offset) : next(type);
    const name = "decodePart" + context.index++;
    const params = fixed ? "reply: Slice<uint8>, at: uint32" : "reader: mut<Reader>";
    const lines = body(type, context, fixed);
    context.helpers.push(["function " + name + "(" + params + "): " + type.label + " {",
        ...lines.map(line => "    " + line), "}", ""].join("\n"));
    return name + (fixed ? "(reply, " + offset + ")" : "(reader)");
}

function body(type, context, fixed) {
    if (type.kind === "optional") {
        const lines = ["const tag = " + (fixed ? "unsigned(reply, at, 4)" : "reader.unsigned(4)") + ";",
            "if (tag === " + type.none + ") {"];
        if (type.item.width) {
            if (fixed) lines.push("    padding(reply.slice(at, at + " + type.width + "), 4);");
            else lines.push("    reader.zeroes(" + type.item.width + ");");
        }
        lines.push("    return null;", "}", 'if (tag !== ' + type.some + ') stop("Invalid option tag");',
            "return " + one(type.item, context, fixed, "at + 4") + ";");
        return lines;
    }
    if (type.kind === "record") {
        const fields = type.fields.map(field =>
            field.name + ": " + one(field.value, context, fixed, "at + " + field.offset));
        return ["return { " + fields.join(", ") + " };"];
    }
    if (type.kind === "fixed") {
        const values = Array.from({ length: type.extent }, (_, i) =>
            one(type.item, context, fixed, "at + " + i * type.item.width));
        return ["return [" + values.join(", ") + "];"];
    }
    const value = one(type.item, context, false, "");
    return ["const length = reader.count();", "let values: " + type.label + " = [];",
        "for (let i: uint32 = 0; i < length; i += 1) values.add(" + value + ");",
        "return move(values);"];
}

export function decodeResult(type, context) {
    if (type.width !== null) {
        const lines = ["if (status !== 0) unexpected(status, reply);", "padding(reply, " + type.width + ");"];
        if (type.kind !== "void") lines.push("return " + one(type, context, true, "0") + ";");
        return lines;
    }
    return [
        "let reader = response(status, reply);",
        "const decoded = " + one(type, context, false, "") + ";",
        "reader.finish(0);",
        type.kind === "string" ? "return decoded;" : "return move(decoded);"
    ];
}

export function typesOf(rows) {
    const records = new Map(), bits = new Set();
    function visit(type) {
        if (type.kind === "record") {
            for (const field of type.fields) visit(field.value);
            const fields = type.fields.map(field => field.name + ": " + field.value.label);
            const alias = "export type " + type.label + " = { " + fields.join(", ") + " };";
            if (records.has(type.label) && records.get(type.label) !== alias) throw Error("Ambiguous " + type.label);
            records.set(type.label, alias);
        }
        if (type.item) visit(type.item);
        if (type.kind.startsWith("float")) bits.add(type.kind.slice(5));
    }
    for (const [, row] of rows) {
        visit(row.result);
        for (const input of row.inputs) visit(input);
    }
    return { aliases: [...records.values()], bits };
}
