import { readFileSync } from "node:fs";
import { names as privateNames } from "./plan.mjs";
import { tokenClass } from "./resources.mjs";
import { argument, writer } from "./encode.mjs";
import { decodeResult, typesOf } from "./unpack.mjs";
import { fixed, zeroed } from "./fixed.mjs";

const cursor = `import { stop } from "./failure";
import { unsigned } from "./fixed";
import { fromBytes } from "./utf8";

export function invalid(): never {
    return stop("Invalid shared service transfer");
}

export function storage(size: uint32): uint8[] {
    let data: uint8[] = [];
    data.reserve(size);
    while (data.len() < size) data.push(0);
    return move(data);
}

function malformed(): never {
    throw new Error("Invalid shared service payload");
}

export class Reader {
    private readonly data: uint8[];
    private at: uint32;

    constructor(data: owned<uint8[]>) {
        this.data = move(data);
        this.at = 0;
    }

    unsigned(this: mut<Reader>, width: uint32): uint64 {
        if (width > this.data.len() - this.at) malformed();
        const n = unsigned(this.data, this.at, width);
        this.at += width;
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
        if (value > 1) malformed();
        return value !== 0;
    }

    count(this: mut<Reader>): uint32 {
        const length = this.unsigned(8);
        if (length > 0xffffffff) malformed();
        return uint32(length);
    }

    private end(this: mut<Reader>): uint32 {
        const length = this.count();
        if (length > this.data.len() - this.at) malformed();
        const begin = this.at;
        this.at += length;
        return begin;
    }

    text(this: mut<Reader>): string {
        const start = this.end();
        const value = fromBytes(this.data.slice(start, this.at));
        if (value === null) malformed();
        return value;
    }

    bytes(this: mut<Reader>): uint8[] {
        const start = this.end();
        return [...this.data.slice(start, this.at)];
    }

    zeroes(this: mut<Reader>, length: uint32): void {
        if (length > this.data.len() - this.at) malformed();
        for (let i: uint32 = 0; i < length; i += 1) {
            if (this.data[this.at] !== 0) malformed();
            this.at += 1;
        }
    }

    finish(this: mut<Reader>, padding: uint32): void {
        if (padding !== this.data.len() - this.at) malformed();
        while (this.at < this.data.len()) {
            if (this.data[this.at] !== 0) malformed();
            this.at += 1;
        }
    }
}
`;

function ticketReader(info, guarded) {
    const imports = [
        'import { unsafe } from "lang:unsafe";',
        'import { Reader, invalid, storage } from "./reader";',
        "import { take, release" + (guarded ? ", finish" : "") + ' } from "./tickets";',
        'import { unsigned } from "./fixed";',
        'import { stop } from "./failure";',
    ];
    if (info) {
        imports.push('import { failed } from "./report";');
    }
    const restore = info ? "failed(payload);" : "invalid();";
    const complete = guarded
        ? `
export function commit(ticket: Slice<uint8>): void {
    const slot = unsigned(ticket, 0, 8);
    const turn = unsigned(ticket, 8, 8);
    // The exact successful payload is decoded. No range crosses this call.
    if (unsafe(() => finish(slot, turn)) !== 0) throw new Error("Failed to commit service owners");
}
`
        : "";
    return (
        imports.join("\n") +
        `
${complete}
export function discard(ticket: Slice<uint8>): void {
    const slot = unsigned(ticket, 0, 8);
    const turn = unsigned(ticket, 8, 8);
    // Only this guard may release the current ticket. No address crosses the call.
    if (unsafe(() => release(slot, turn)) !== 0) invalid();
}

export function takePayload(ticket: Slice<uint8>): Reader {
    const slot = unsigned(ticket, 0, 8);
    const turn = unsigned(ticket, 8, 8);
    const size = unsigned(ticket, 16, 8);
    if (size > 0xffffffff) throw new Error("Shared service result is too large");
    let payload = storage(uint32(size));
    // The fresh initialized list has exactly size bytes and remains exclusive until return.
    if (unsafe(() => take(slot, turn, payload.slice(0), size)) !== 0) {
        throw new Error("Rejected shared service result");
    }
    return new Reader(move(payload));
}

function claim(ticket: Slice<uint8>): Reader {
    try {
        return takePayload(ticket);
    } catch (error) {
        discard(ticket);
        invalid();
    }
}

export function unexpected(status: uint32, ticket: Slice<uint8>): never {
    if (status === 1) discard(ticket);
    if (status === 2) {
        let payload = claim(ticket);
        ${restore}
    }
    if (status === 4) stop("Shared service failed outside operation");
    return invalid();
}

export function response(status: uint32, ticket: Slice<uint8>): Reader {
    if (status !== 1) unexpected(status, ticket);
    return claim(ticket);
}
`
    );
}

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
        "type Report = { kind: uint32, code: int32 | string | null, message: string, place: string };",
        "",
        "function decode(reader: mut<Reader>): Report {",
        "    const kind = uint32(reader.unsigned(4));",
        "    const tag = uint32(reader.unsigned(4));",
        "    if (kind === 0xffffffff) {",
        "        if (tag !== " + info.absent + ") { invalid(); }",
        "    } else if (kind > " + info.lastKind + ") { invalid(); }",
        "    const code = nativeCode(reader, tag);",
        "    const message = reader.text();",
        "    const place = reader.text();",
        "    reader.finish(0);",
        "    return { kind, code, message, place };",
        "}",
        "",
        "function checked(reader: mut<Reader>): Report {",
        "    try {",
        "        return decode(reader);",
        "    } catch (error) {",
        "        invalid();",
        "    }",
        "}",
        "",
        "export function failed(reader: mut<Reader>): never {",
        "    const report = checked(reader);",
        "    if (report.kind === 0xffffffff) return raise(null, report.code, report.message, report.place);",
        "    return raise(report.kind, report.code, report.message, report.place);",
        "}",
        "",
    ].join("\n");
}

function reader(row, index, context, retirement) {
    const params = row.inputs.map(
        input => input.name + ": " + (input.mode === "read" ? input.label : input.mode + "<" + input.label + ">"),
    );
    const { local } = context;
    const reply = local("reply");
    const lines = [zeroed(row.capacity, reply)];
    const args = row.inputs.flatMap(input => argument(input, lines, context));
    args.push(reply + ".slice(0)", String(row.capacity));
    lines.push(
        "// Stable initialized ranges have exact counts. Each writable range and the fresh reply are exclusive.",
    );
    lines.push(
        "const " +
            local("status") +
            " = " +
            local("unsafe") +
            "(() => " +
            local("entry" + index) +
            "(" +
            args.join(", ") +
            "));",
    );
    const { result } = row;
    lines.push(...decodeResult(result, context));
    const body =
        row.fallible && !retirement
            ? lines
            : [
                  "try {",
                  ...lines.map(line => "    " + line),
                  "} catch (" + local("error") + ") {",
                  "    " + local("stop") + '("Damaged shared service at ' + row.key + '");',
                  "}",
              ];
    const declaration = retirement ? "function " + retirement : "export function " + row.name;
    return [
        declaration + "(" + params.join(", ") + "): " + result.label + " {",
        ...body.map(line => "    " + line),
        "}",
        "",
    ].join("\n");
}

function automatic(row) {
    const owner = row.inputs[0];
    return owner?.kind === "resource" && owner.retire === row.key && !owner.implicit;
}

function languageImport(local, name, module) {
    const binding = local(name);
    const selected = binding === name ? name : name + " as " + binding;
    return "import { " + selected + ' } from "lang:' + module + '";';
}

function tokenModule(resources, operations) {
    const local = privateNames([
        ...resources.map(r => r.label),
        ...operations.filter(automatic).map(row => row.inputs[0].name),
    ]);
    const classes = [];
    const methods = [];
    const imports = [];
    const imported = name => (name === local(name) ? name : name + " as " + local(name));
    if (resources.some(type => type.implicit)) {
        imports.push(languageImport(local, "Copy", "capabilities"));
    }
    for (const type of resources) {
        if (type.implicit) {
            classes.push(tokenClass(type, local));
            continue;
        }
        const index = operations.findIndex(row => row.key === type.retire);
        const name = local("retire" + type.label);
        const group = "./group" + Math.floor(index / 12);
        imports.push("import { " + imported("entry" + index) + ' } from "' + group + '";');
        methods.push(reader(operations[index], index, { local }, name));
        classes.push(tokenClass(type, local, name));
    }
    if (methods.length) {
        imports.push(
            languageImport(local, "drop", "classes"),
            languageImport(local, "unsafe", "unsafe"),
            "import { " + imported("padding") + ' } from "./fixed";',
            "import { " + imported("stop") + ' } from "./failure";',
            "import { " + imported("unexpected") + ' } from "./response";',
            "",
        );
    }
    return [...imports, ...classes, ...methods].join("\n");
}

function moduleText(rows, wire, resources, support) {
    const imports = new Map([
        ["fixed", ["padding", "flag", "unsigned", "signed"]],
        ["response", ["unexpected", "response"]],
        ["failure", ["stop"]],
    ]);
    const methods = [];
    if (rows.some(([, row]) => row.result.owners)) {
        imports.get("response").push("takePayload", "discard", "commit");
    }
    const module = rows[0][1].parts.join(".");
    const { aliases, bits, handles, labels } = typesOf(rows);
    const authored = rows.flatMap(([, row]) => [row.name, ...row.inputs.map(input => input.name)]);
    const local = privateNames([...authored, ...labels, ...handles]);
    for (const width of bits) {
        support.bits.add(width);
    }
    if (handles.size) {
        const names = [...handles];
        if (rows.some(([, row]) => row.result.owners)) {
            for (const name of names) {
                methods.push(
                    [
                        "function " + local("decode" + name) + "(reader: mut<" + local("Reader") + ">): " + name + " {",
                        "    const slot = reader.unsigned(8);",
                        "    const turn = reader.unsigned(8);",
                        '    if (slot === 0 || turn === 0) throw new Error("Invalid owner");',
                        "    return new " + name + "(slot, turn);",
                        "}",
                        "",
                    ].join("\n"),
                );
            }
        }
        if (rows.some(([, row]) => row.result.fixedOwners || row.result.kind === "resource")) {
            for (const name of names) {
                methods.push(
                    [
                        "function " +
                            local("decode" + name + "At") +
                            "(reply: Slice<uint8>, at: uint32): " +
                            name +
                            " {",
                        "    const slot = " + local("unsigned") + "(reply, at, 8);",
                        "    const turn = " + local("unsigned") + "(reply, at + 8, 8);",
                        "    if (slot === 0 || turn === 0) " + local("stop") + '("Invalid service owner");',
                        "    return new " + name + "(slot, turn);",
                        "}",
                        "",
                    ].join("\n"),
                );
            }
        }
        imports.set("handles", names);
        const own = resources.filter(item => item.module === module).map(item => item.label);
        if (own.length) {
            methods.push("export { " + own.join(", ") + ' } from "' + wire + 'handles";');
        }
    }
    const context = { local, index: 0, helpers: [], generated: new Map() };
    imports.set("reader", ["Reader"]);
    if (bits.size) {
        imports.set(
            "bits",
            [...bits].flatMap(n => ["floatOf" + n, "bitsOf" + n]),
        );
    }
    for (const [index, row] of rows) {
        if (automatic(row)) {
            continue;
        }
        const group = "group" + Math.floor(index / 12);
        if (!imports.has(group)) {
            imports.set(group, []);
        }
        imports.get(group).push("entry" + index);
        methods.push(reader(row, index, context));
    }
    if (context.writer) {
        support.writer = true;
        imports.set("writer", ["putWord", "putBytes"]);
    }
    function imported(name) {
        return name === local(name) ? name : name + " as " + local(name);
    }
    const header = [...imports].map(
        ([name, bindings]) =>
            "import { " +
            [...new Set(bindings)].map(name === "handles" ? value => value : imported).join(", ") +
            ' } from "' +
            wire +
            name +
            '";',
    );
    if (rows.some(([, row]) => !automatic(row))) {
        header.unshift(languageImport(local, "unsafe", "unsafe"));
        if (context.text) {
            header.unshift("import { " + imported("toBytes") + ' } from "' + wire + 'utf8";');
        }
    }
    return [...header, "", ...aliases, "", ...context.helpers, ...methods].join("\n");
}

export function readers(files, operations, info, resources, { support: folder, groups }) {
    const support = { bits: new Set(), writer: false };
    const directory = "src/" + folder + "/";
    if (resources.length) {
        files.set(directory + "handles.ts", tokenModule(resources, operations));
    }
    files.set(directory + "fixed.ts", fixed);

    files.set(directory + "utf8.ts", readFileSync(new URL("./utf8.ts", import.meta.url), "utf8"));
    files.set(directory + "reader.ts", cursor);
    const response = ticketReader(
        info,
        operations.some(row => row.result.owners),
    );
    files.set(directory + "response.ts", response);
    if (info) {
        files.set(directory + "report.ts", report(info));
    }
    for (const [path, rows] of groups) {
        const depth = path.split("/").length - 1;
        const wire = (depth ? "../".repeat(depth) : "./") + folder + "/";
        files.set("src/" + path + ".ts", moduleText(rows, wire, resources, support));
    }
    if (support.writer) {
        files.set(directory + "writer.ts", writer);
    }
    return support.bits;
}
