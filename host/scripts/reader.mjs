const cursor = `export function invalid(): never {
    throw new Error("Invalid shared service transfer");
}

export function storage(size: uint32): uint8[] {
    let data: uint8[] = [];
    data.reserve(size);
    while (data.count < size) data.add(0);
    return move(data);
}

export class Reader {
    private readonly data: uint8[];
    private at: uint32;

    constructor(data: owned<uint8[]>) {
        this.data = move(data);
        this.at = 0;
    }

    unsigned(this: mut<Reader>, width: uint32): uint64 {
        if (width > 8 || width > this.data.count - this.at) invalid();
        let n: uint64 = 0;
        for (let i: uint32 = 0; i < width; i += 1) {
            n |= uint64(this.data[this.at]) << (8 * i);
            this.at += 1;
        }
        return n;
    }

    signed(this: mut<Reader>, width: uint32): int64 {
        const value = this.unsigned(width);
        const high = uint64(1) << (width * 8 - 1);
        if ((value & high) === 0) return int64(value);
        return -1 - int64((high - 1) - (value - high));
    }

    flag(this: mut<Reader>): boolean {
        const value = this.unsigned(1);
        if (value > 1) invalid();
        return value !== 0;
    }

    count(this: mut<Reader>): uint32 {
        const length = this.unsigned(8);
        if (length > 0xffffffff) invalid();
        return uint32(length);
    }

    private end(this: mut<Reader>): uint32 {
        const length = this.count();
        if (length > this.data.count - this.at) invalid();
        const begin = this.at;
        this.at += length;
        return begin;
    }

    text(this: mut<Reader>): string {
        const start = this.end();
        const value = string.fromBytes(this.data.slice(start, this.at));
        if (value === null) invalid();
        return value;
    }

    bytes(this: mut<Reader>): uint8[] {
        const start = this.end();
        return [...this.data.slice(start, this.at)];
    }

    finish(this: mut<Reader>, padding: uint32): void {
        if (padding !== this.data.count - this.at) invalid();
        while (this.at < this.data.count) {
            if (this.data[this.at] !== 0) invalid();
            this.at += 1;
        }
    }
}
`;

const tickets = `import { Reader, invalid, storage } from "./reader";
import { take, release } from "./tickets";
import { failed } from "./report";

function claim(bytes: owned<uint8[]>): Reader {
    let ticket = new Reader(move(bytes));
    const slot = ticket.unsigned(8);
    const turn = ticket.unsigned(8);
    let live = true;
    try {
        const length = ticket.count();
        ticket.finish(0);
        let payload = storage(length);
        // The fresh initialized list has exactly length bytes and remains exclusive until return.
        if (unsafe(() => take(slot, turn, payload.slice(0), uint64(length))) !== 0) invalid();
        live = false;
        return new Reader(move(payload));
    } finally {
        // This is the same unclaimed slot and turn. No range crosses this call.
        if (live && unsafe(() => release(slot, turn)) !== 0) invalid();
    }
}

export function response(status: uint32, bytes: owned<uint8[]>, variable: boolean): Reader {
    if (status === 0 && !variable) return new Reader(move(bytes));
    if (status === 1 || status === 2) {
        let payload = claim(move(bytes));
        if (status === 2) failed(payload);
        if (!variable) invalid();
        return move(payload);
    }
    if (status === 4) throw new Error("Shared service failed outside operation");
    invalid();
}
`;

function report(info) {
    return [
        'import { Reader, invalid } from "./reader";',
        'import { raise } from "./failure";',
        "",
        "function nativeCode(reader: mut<Reader>, tag: uint32): int32 | string | null {",
        "    if (tag === " + info.number + ") return int32(reader.signed(4));",
        "    if (tag === " + info.text + ") return reader.text();",
        "    if (tag === " + info.absent + ") return null;",
        "    invalid();",
        "}",
        "",
        "export function failed(reader: mut<Reader>): never {",
        "    const kind = uint32(reader.unsigned(4));",
        "    const tag = uint32(reader.unsigned(4));",
        "    if (kind === 0xffffffff) {",
        "        if (tag !== " + info.absent + ") invalid();",
        "    } else if (kind >= " + info.names.length + ") invalid();",
        "    const code = nativeCode(reader, tag);",
        "    const message = reader.text();",
        "    const place = reader.text();",
        "    reader.finish(0);",
        "    if (kind === 0xffffffff) return raise(null, code, message, place);",
        "    return raise(kind, code, message, place);",
        "}", ""
    ].join("\n");
}

function argument(input, lines) {
    if (input.kind === "boolean") return [input.name + " ? 1 : 0"];
    if (!input.span) return [input.name];
    let value = input.name;
    if (input.kind === "string") {
        value = input.id + "Bytes";
        lines.push("const " + value + " = " + input.name + ".toBytes();");
    }
    return [value + ".slice(0)", "uint64(" + value + ".count)"];
}

function decode(result) {
    switch (result.kind) {
        case "boolean": return "reader.flag()";
        case "string": return "reader.text()";
        case "bytes": return "reader.bytes()";
        case "int64": return "reader.signed(8)";
        case "uint64": return "reader.unsigned(8)";
        case "float32": return "floatOf32(uint32(reader.unsigned(4)))";
        case "float64": return "floatOf64(reader.unsigned(8))";
        default: {
            const read = result.kind.startsWith("uint") ? "unsigned" : "signed";
            return result.kind + "(reader." + read + "(" + result.width + "))";
        }
    }
}

function reader(row, index) {
    const params = row.inputs.map(input => input.name + ": " +
        (input.mode === "read" ? input.shape.label : "owned<" + input.shape.label + ">"));
    const lines = ["let reply = storage(" + row.capacity + ");"];
    const args = row.inputs.flatMap(input => argument(input, lines));
    args.push("reply.slice(0)", String(row.capacity));
    lines.push("// All inputs are stable reads. The exact, initialized reply is fresh and exclusive for this call.");
    lines.push("const status = unsafe(() => entry" + index + "(" + args.join(", ") + "));");
    const { result } = row;
    lines.push("let reader = response(status, move(reply), " + (result.width === null) + ");");
    const returns = result.kind !== "void";
    if (returns) lines.push("const value = " + decode(result) + ";");
    lines.push("reader.finish(" + (result.width === null ? 0 : row.capacity - result.width) + ");");
    if (returns) lines.push(result.span && result.kind !== "string" ? "return move(value);" : "return value;");
    return [
        "export function " + row.name + "(" + params.join(", ") + "): " + result.label + " {",
        ...lines.map(line => "    " + line), "}", ""
    ].join("\n");
}

function moduleText(rows, wire) {
    const imports = new Map([["reader", ["storage"]], ["response", ["response"]]]);
    const methods = [];
    for (const [index, row] of rows) {
        const group = "group" + Math.floor(index / 12);
        if (!imports.has(group)) imports.set(group, []);
        imports.get(group).push("entry" + index);
        if (row.result.kind.startsWith("float")) {
            if (!imports.has("bits")) imports.set("bits", []);
            imports.get("bits").push("floatOf" + row.result.kind.slice(5));
        }
        methods.push(reader(row, index));
    }
    const header = [...imports].map(([name, bindings]) =>
        'import { ' + [...new Set(bindings)].join(", ") + ' } from "' + wire + name + '";');
    return [...header, "", ...methods].join("\n");
}

export function readers(files, operations, info) {
    files.set("src/host/wire/reader.ts", cursor);
    files.set("src/host/wire/response.ts", tickets);
    files.set("src/host/wire/report.ts", report(info));
    const modules = new Map();
    for (const [index, row] of operations.entries()) {
        const path = row.parts.join("/");
        if (!modules.has(path)) modules.set(path, []);
        modules.get(path).push([index, row]);
    }
    for (const [path, rows] of modules) {
        const depth = path.split("/").length - 1;
        const wire = (depth ? "../".repeat(depth) : "./") + "wire/";
        files.set("src/host/" + path + ".ts", moduleText(rows, wire));
    }
}
