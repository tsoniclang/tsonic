import { expression } from "./fixed.mjs";

const packed = new Set(["record", "optional", "fixed", "list", "union"]);

function next(type, source, local) {
    switch (type.kind) {
        case "string":
            return source + ".text()";
        case "bytes":
            return source + ".bytes()";
        case "boolean":
            return source + ".flag()";
        case "int64":
            return source + ".signed(8)";
        case "uint64":
            return source + ".unsigned(8)";
        case "float32":
            return local("floatOf32") + "(uint32(" + source + ".unsigned(4)))";
        case "float64":
            return local("floatOf64") + "(" + source + ".unsigned(8))";
        default: {
            const read = type.kind.startsWith("int") ? "signed" : "unsigned";
            return type.kind + "(" + source + "." + read + "(" + type.width + "))";
        }
    }
}

function one(type, context, fixed, offset, source = fixed ? "reply" : "reader") {
    const { local } = context;
    const args = "(" + source + (fixed ? ", " + offset : "") + ")";
    if (type.kind === "resource") {
        return local("decode" + type.label + (fixed ? "At" : "")) + args;
    }
    if (!packed.has(type.kind)) {
        return fixed ? expression(type, offset, source, local) : next(type, source, local);
    }
    const key = (fixed ? "fixed:" : "dynamic:") + type.typeId + ":" + type.label;
    const previous = context.generated.get(key);
    if (previous) {
        return previous + args;
    }
    const name = local("decodePart" + context.index++);
    context.generated.set(key, name);
    const params = fixed ? "reply: Slice<uint8>, at: uint32" : "reader: mut<" + local("Reader") + ">";
    const lines = body(type, context, fixed);
    context.helpers.push(
        [
            "function " + name + "(" + params + "): " + type.label + " {",
            ...lines.map(line => "    " + line),
            "}",
            "",
        ].join("\n"),
    );
    return name + args;
}

function alternatives(type, context, fixed) {
    const lines = [
        "const tag = " + (fixed ? context.local("unsigned") + "(reply, at, 4)" : "reader.unsigned(4)") + ";",
    ];
    for (const arm of type.cases) {
        lines.push("if (tag === " + arm.tag + ") {");
        const item = arm.value ? one(arm.value, context, fixed, "at + 4") : "null";
        if (arm.padding) {
            const end = 4 + (arm.value?.width ?? 0);
            if (fixed) {
                lines.push(
                    "    " + context.local("padding") + "(reply.slice(at, at + " + type.width + "), " + end + ");",
                );
            } else {
                if (arm.value) {
                    lines.push("    const value = " + item + ";");
                }
                lines.push("    reader.zeroes(" + arm.padding + ");");
            }
        }
        lines.push("    return " + (!fixed && arm.padding && arm.value ? "move(value)" : item) + ";", "}");
    }
    return [
        ...lines,
        fixed ? context.local("stop") + '("Invalid alternative tag");' : 'throw new Error("Invalid alternative tag");',
    ];
}

function body(type, context, fixed) {
    if (type.kind === "union") {
        return alternatives(type, context, fixed);
    }
    if (type.kind === "optional") {
        const lines = [
            "const tag = " + (fixed ? context.local("unsigned") + "(reply, at, 4)" : "reader.unsigned(4)") + ";",
            "if (tag === " + type.none + ") {",
        ];
        if (type.item.width) {
            if (fixed) {
                lines.push("    " + context.local("padding") + "(reply.slice(at, at + " + type.width + "), 4);");
            } else {
                lines.push("    reader.zeroes(" + type.item.width + ");");
            }
        }
        const invalid = fixed
            ? context.local("stop") + '("Invalid option tag");'
            : 'throw new Error("Invalid option tag");';
        lines.push(
            "    return null;",
            "}",
            "if (tag !== " + type.some + ") " + invalid,
            "return " + one(type.item, context, fixed, "at + 4") + ";",
        );
        return lines;
    }
    if (type.kind === "record") {
        const fields = type.fields.map(
            field => field.name + ": " + one(field.value, context, fixed, "at + " + field.offset),
        );
        return ["return { " + fields.join(", ") + " };"];
    }
    if (type.kind === "fixed") {
        const values = Array.from({ length: type.extent }, (_, i) =>
            one(type.item, context, fixed, "at + " + i * type.item.width),
        );
        return ["return [" + values.join(", ") + "];"];
    }
    const value = one(type.item, context, false, "");
    return [
        "const length = reader.count();",
        "let values: " + type.label + " = [];",
        "for (let i: uint32 = 0; i < length; i += 1) values.push(" + value + ");",
        "return move(values);",
    ];
}

export function decodeResult(type, context) {
    const { local } = context;
    const reply = local("reply"),
        status = local("status"),
        reader = local("reader");
    const value = local("decoded"),
        pending = local("pending");
    const unexpected = local("unexpected") + "(" + status + ", " + reply + ");";
    const damaged = message => [
        "} catch (" + local("error") + ") {",
        "    " + local("stop") + '("' + message + '");',
        "}",
    ];
    if (type.kind === "never") {
        return ["return " + unexpected];
    }
    if (type.width !== null) {
        const lines = [
            "if (" + status + " !== 0) " + unexpected,
            local("padding") + "(" + reply + ", " + type.width + ");",
        ];
        if (type.kind !== "void") {
            lines.push("return " + one(type, context, true, "0", reply) + ";");
        }
        return lines;
    }
    const decode = one(type, context, false, "", reader);
    if (type.owners) {
        return [
            "if (" + status + " !== 1) " + unexpected,
            "let " + pending + " = true;",
            "try {",
            "    try {",
            "        let " + reader + " = " + local("takePayload") + "(" + reply + ");",
            "        const " + value + " = " + decode + ";",
            "        " + reader + ".finish(0);",
            "        " + local("commit") + "(" + reply + ");",
            "        " + pending + " = false;",
            "        return move(" + value + ");",
            "    } finally {",
            "        if (" + pending + ") " + local("discard") + "(" + reply + ");",
            "    }",
            ...damaged("Invalid resource reply"),
        ];
    }
    return [
        "let " + reader + " = " + local("response") + "(" + status + ", " + reply + ");",
        "try {",
        "    const " + value + " = " + decode + ";",
        "    " + reader + ".finish(0);",
        "    return " + (type.kind === "string" ? value : "move(" + value + ")") + ";",
        ...damaged("Invalid service reply"),
    ];
}

export function typesOf(rows) {
    const records = new Map(),
        bits = new Set(),
        handles = new Set();
    function visit(type) {
        if (type.kind === "union") {
            const members = type.cases.map(({ value }) => {
                if (value) {
                    visit(value);
                }
                return value?.label ?? "null";
            });
            const alias = "export type " + type.label + " = " + members.join(" | ") + ";";
            if (records.has(type.label) && records.get(type.label) !== alias) {
                throw Error("Ambiguous " + type.label);
            }
            records.set(type.label, alias);
        }
        if (type.kind === "record") {
            for (const field of type.fields) {
                visit(field.value);
            }
            const fields = type.fields.map(field => field.name + ": " + field.value.label);
            const alias = "export type " + type.label + " = { " + fields.join(", ") + " };";
            if (records.has(type.label) && records.get(type.label) !== alias) {
                throw Error("Ambiguous " + type.label);
            }
            records.set(type.label, alias);
        }
        if (type.item) {
            visit(type.item);
        }
        if (type.kind === "resource") {
            handles.add(type.label);
        }
        if (type.kind.startsWith("float")) {
            bits.add(type.kind.slice(5));
        }
    }
    for (const [, row] of rows) {
        visit(row.result);
        for (const input of row.inputs) {
            visit(input);
        }
    }
    return { aliases: [...records.values()], labels: records.keys(), bits, handles };
}
