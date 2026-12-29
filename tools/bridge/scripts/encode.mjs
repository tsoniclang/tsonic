import { zeroed } from "./fixed.mjs";

export const writer = `export function putWord(data: mut<uint8[]>, bits: uint64, width: uint32): void {
    for (let i: uint32 = 0; i < width; i += 1) data.push(uint8((bits >> (8 * i)) & 255));
}

export function putBytes(data: mut<uint8[]>, bytes: Slice<uint8>): void {
    putWord(data, uint64(bytes.len()), 8);
    for (const byte of bytes) data.push(byte);
}
`;

function bits(type, value, local) {
    if (type.kind === "boolean") {
        return value + " ? 1 : 0";
    }
    if (type.kind.startsWith("float")) {
        return "uint64(" + local("bitsOf" + type.kind.slice(5)) + "(" + value + "))";
    }
    const word = "uint64(" + value + ")";
    if (!type.kind.startsWith("int")) {
        return word;
    }
    return value + " < 0 ? 0xffffffffffffffff - uint64(-1 - int64(" + value + ")) : " + word;
}

// Optional positions on direct I/O stay on the caller's stack.
function fixedOption(input, lines, local) {
    const { id, item, name, width, none, some } = input;
    const buffer = local(id + "Bytes");
    const word = local("word"),
        i = local("i");
    lines.push(
        zeroed(width, buffer),
        "if (" + name + " === null) {",
        "    " + buffer + "[0] = " + none + ";",
        "} else {",
        "    " + buffer + "[0] = " + some + ";",
        "    const " + word + ": uint64 = " + bits(item, name, local) + ";",
        "    for (let " + i + ": uint32 = 0; " + i + " < " + item.width + "; " + i + " += 1) {",
        "        " + buffer + "[4 + " + i + "] = uint8((" + word + " >> (" + i + " * 8)) & 255);",
        "    }",
        "}",
    );
    return [buffer + ".slice(0)", String(width)];
}

function alternative(arm, context) {
    const test = arm.value ? "is<" + arm.value.label + ">(value)" : "value === null";
    const lines = ["if (" + test + ") {", "    " + context.local("putWord") + "(data, " + arm.tag + ", 4);"];
    if (arm.value) {
        lines.push("    " + put(arm.value, "value", context));
    }
    if (arm.padding) {
        lines.push("    for (let i: uint32 = 0; i < " + arm.padding + "; i += 1) data.push(0);");
    }
    return [...lines, "    return;", "}"];
}

function body(type, context) {
    const putWord = context.local("putWord");
    switch (type.kind) {
        case "union":
            return [
                ...type.cases.flatMap(arm => alternative(arm, context)),
                context.local("stop") + '("Unknown input alternative");',
            ];
        case "resource":
            return [putWord + "(data, value.slot, 8);", putWord + "(data, value.turn, 8);"];
        case "record":
            return type.fields.map(field => put(field.value, "value." + field.name, context));
        case "optional": {
            const padding = type.item.width
                ? ["    for (let i: uint32 = 0; i < " + type.item.width + "; i += 1) data.push(0);"]
                : [];
            return [
                "if (value === null) {",
                "    " + putWord + "(data, " + type.none + ", 4);",
                ...padding,
                "    return;",
                "}",
                putWord + "(data, " + type.some + ", 4);",
                put(type.item, "value", context),
            ];
        }
        case "fixed":
        case "list":
        case "slice": {
            const count = type.kind === "fixed" ? [] : [putWord + "(data, uint64(value.len()), 8);"];
            return [...count, "for (const item of value) {", "    " + put(type.item, "item", context), "}"];
        }
        default:
            throw Error("Unknown compound " + type.kind);
    }
}

function put(type, value, context, destination = "data") {
    if (type.kind === "bytes" || type.kind === "string") {
        if (type.kind === "string") {
            context.text = true;
        }
        const bytes = value + (type.kind === "string" ? "." + context.local("toBytes") + "()" : "");
        return context.local("putBytes") + "(" + destination + ", " + bytes + ".slice(0));";
    }
    if (!type.span) {
        return (
            context.local("putWord") +
            "(" +
            destination +
            ", " +
            bits(type, value, context.local) +
            ", " +
            type.width +
            ");"
        );
    }
    const key = "encode:" + type.typeId + ":" + type.label;
    const previous = context.generated.get(key);
    if (previous) {
        return previous + "(" + destination + ", " + value + ");";
    }
    const name = context.local("encodePart" + context.index++);
    context.generated.set(key, name);
    const lines = body(type, context);
    context.helpers.push(
        [
            "function " + name + "(data: mut<uint8[]>, value: " + type.label + "): void {",
            ...lines.map(line => "    " + line),
            "}",
            "",
        ].join("\n"),
    );
    return name + "(" + destination + ", " + value + ");";
}

export function argument(input, lines, context) {
    const { local } = context;
    if (input.kind === "resource") {
        const buffer = local(input.id + "Bytes"),
            i = local("i");
        lines.push(
            zeroed(16, buffer),
            "for (let " + i + ": uint32 = 0; " + i + " < 8; " + i + " += 1) {",
            "    " + buffer + "[" + i + "] = uint8((" + input.name + ".slot >> (8 * " + i + ")) & 255);",
            "    " + buffer + "[8 + " + i + "] = uint8((" + input.name + ".turn >> (8 * " + i + ")) & 255);",
            "}",
        );
        return [buffer + ".slice(0)", "16"];
    }
    if (input.kind === "boolean") {
        return [input.name + " ? 1 : 0"];
    }
    if (!input.span) {
        return [input.name];
    }
    if (input.kind === "optional" && !input.item.span) {
        return fixedOption(input, lines, local);
    }
    let value = input.name;
    if (input.kind === "string") {
        value = local(input.id + "Bytes");
        context.text = true;
        lines.push("const " + value + " = " + input.name + "." + local("toBytes") + "();");
    } else if (input.kind !== "bytes") {
        value = local(input.id + "Bytes");
        context.writer = true;
        lines.push("let " + value + ": uint8[] = [];", put(input, input.name, context, value));
    }
    const size = local(input.id + "Count");
    lines.push("const " + size + " = uint64(" + value + ".len());");
    return [input.kind === "bytes" && input.shape.family === "slice" ? value : value + ".slice(0)", size];
}
