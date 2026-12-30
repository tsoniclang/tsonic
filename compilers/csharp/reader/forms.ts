import { Nulls } from "./packages/attributes";
import { Type } from "./packages/signatures";
import { Spellings } from "./packages/identity";

export function scalar(name: string): string {
    const native: string[] = [
        "Void",
        "Boolean",
        "Char",
        "SByte",
        "Byte",
        "Int16",
        "UInt16",
        "Int32",
        "UInt32",
        "Int64",
        "UInt64",
        "Int128",
        "UInt128",
        "Half",
        "Single",
        "Double",
        "IntPtr",
        "UIntPtr",
        "String",
    ];
    const forms: string[] = [
        "void",
        "boolean",
        "uint16",
        "int8",
        "uint8",
        "int16",
        "uint16",
        "int32",
        "uint32",
        "int64",
        "uint64",
        "int128",
        "uint128",
        "float16",
        "float32",
        "float64",
        "int64",
        "uint64",
        "string",
    ];
    for (let i: uint32 = 0; i < native.len(); i += 1) {
        if ("System." + native[i] === name) {
            return forms[i];
        }
    }
    return "";
}

export function tupleFields(): string[] {
    return ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"];
}

export class Form {
    text: string;
    conversion: string;
    reference: boolean;
    constructor(text: string, conversion: string, reference: boolean) {
        this.text = text;
        this.conversion = conversion;
        this.reference = reference;
    }
}

export function project(type: Type, output: boolean, nullable: uint32, names: Spellings): Form {
    let flags = new Nulls(nullable);
    return annotated(type, output, flags, true, names);
}

export function annotated(type: Type, output: boolean, flags: mut<Nulls>, returned: boolean, names: Spellings): Form {
    if (type.name === "*") {
        throw new Error("Unmanaged pointer signature");
    }
    const basic = scalar(type.name);
    const skip =
        type.name === "System.Nullable\u00601" ||
        (type.value && type.args.len() === 0) ||
        (!basic.isEmpty() && basic !== "string");
    const nullable: uint32 = skip ? 0 : flags.next();
    let value = plain(type, output, flags, names);
    if (value.reference && (nullable === 2 || (output && nullable !== 1))) {
        value.text += " | null";
    }
    if (returned && type.reference && output && (value.reference || basic.isEmpty()) && basic !== "string") {
        throw new Error("No stable origin for a returned reference");
    }
    return move(value);
}

// LLD 6 and 11 use one projection for call conversion and delivery.
export function taskProjection(name: string): boolean {
    return (
        name === "System.Threading.Tasks.Task" ||
        name === "System.Threading.Tasks.ValueTask" ||
        name === "System.Threading.Tasks.Task\u00601" ||
        name === "System.Threading.Tasks.ValueTask\u00601"
    );
}

function plain(type: Type, output: boolean, flags: mut<Nulls>, names: Spellings): Form {
    if (type.parameter()) {
        return new Form(type.name, "handle", true);
    }
    const name = type.name;
    const basic = scalar(name);
    if (!basic.isEmpty()) {
        if (basic === "string") {
            return new Form(basic, "text", true);
        }
        if (name === "System.IntPtr" || name === "System.UIntPtr" || name === "System.Char") {
            return new Form(basic, name, false);
        }
        return new Form(basic, "direct", false);
    }
    let args: string[] = [];
    let conversions: string[] = [];
    for (const arg of type.args) {
        const part = annotated(arg, output, flags, false, names);
        args.push(part.text);
        conversions.push(part.conversion);
    }
    if (args.len() === 0 && name.contains("\u0060")) {
        throw new Error("Open type in signature");
    }
    if (name === "System.Nullable\u00601") {
        if (args[0].contains(" | null")) {
            throw new Error("Nested absence");
        }
        return new Form(args[0] + " | null", "nullable(" + conversions[0] + ")", false);
    }
    if (name === "System.Span\u00601" || name === "System.ReadOnlySpan\u00601") {
        if (output || conversions[0] !== "direct") {
            throw new Error("Span has no stable compatible storage");
        }
        const text = "Slice<" + args[0] + ">";
        return new Form(name === "System.Span\u00601" ? "mut<" + text + ">" : text, "span", false);
    }
    if (taskProjection(name)) {
        const result = args.len() === 0 ? "void" : args[0];
        const task = "Task<" + result + ">";
        return new Form(output ? task : "owned<" + task + ">", "await(" + conversions.join(",") + ")", false);
    }
    if (name === "Array") {
        return new Form("ClrArray<" + args[0] + ">", "array", true);
    }
    if (name.startsWith("System.ValueTuple\u0060")) {
        let fields: string[] = [];
        const labels = tupleFields();
        if (args.len() > labels.len()) {
            throw new Error(
                "CLR tuples of eight or more elements have a nested tail. Expose a named record in the .NET signature.",
            );
        }
        for (let i: uint32 = 0; i < args.len(); i += 1) {
            fields.push(labels[i] + ": " + args[i]);
        }
        return new Form("{ " + fields.join("; ") + " }", "tuple(" + conversions.join(",") + ")", false);
    }
    const suffix = args.len() === 0 ? "" : "<" + args.join(", ") + ">";
    return new Form(names.local(name) + suffix, type.value ? "value" : "handle", !type.value);
}
