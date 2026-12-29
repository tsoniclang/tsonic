import { Bytes } from "./bytes";
import { Streams } from "./streams";

// u2, u4, string, GUID, blob, direct table number or a coded index.
function schema(id: uint32): string {
    const rows: string[] = [
        "w s g g g",
        "scope s s",
        "d s s type 4 6",
        "4",
        "w s b",
        "6",
        "d w w s b 8",
        "8",
        "w w s",
        "2 type",
        "parent s b",
        "w constant b",
        "attribute ctor b",
        "marshal b",
        "w security b",
        "w d 2",
        "d 4",
        "b",
        "2 20",
        "20",
        "w s type",
        "2 23",
        "23",
        "w s b",
        "w 6 event",
        "2 method method",
        "s",
        "b",
        "w forwarded s 26",
        "d 4",
        "d d",
        "d",
        "d w w w w d b s s",
        "d",
        "d d d",
        "w w w w d b s s b",
        "d 35",
        "d d d 35",
        "d s b",
        "d d s s implementation",
        "d d s implementation",
        "2 2",
        "w w owner s",
        "method b",
        "42 type",
    ];
    if (id >= rows.len()) {
        throw new Error("Unknown metadata table");
    }
    return rows[id];
}

function coded(name: string): string {
    if (name === "scope") {
        return "4 0 26 35 1";
    }
    if (name === "type") {
        return "4 2 1 27";
    }
    if (name === "parent") {
        return "8 2 1 26 6 27";
    }
    if (name === "constant") {
        return "4 4 8 23";
    }
    if (name === "attribute") {
        return "32 6 4 1 2 8 9 10 0 14 23 20 17 26 27 32 35 38 39 40 42 44 43";
    }
    if (name === "ctor") {
        return "8 6 10";
    }
    if (name === "marshal") {
        return "2 4 8";
    }
    if (name === "security") {
        return "4 2 6 32";
    }
    if (name === "event") {
        return "2 20 23";
    }
    if (name === "method") {
        return "2 6 10";
    }
    if (name === "forwarded") {
        return "2 4 6";
    }
    if (name === "implementation") {
        return "4 38 35 39";
    }
    if (name === "owner") {
        return "2 2 6";
    }
    return "1 " + name;
}

export class Tables {
    private counts: uint32[];
    private starts: uint32[];
    private widths: uint32[];
    private columns: uint32[];
    private sizes: uint32[];
    readonly end: uint32;
    constructor(b: Bytes, streams: Streams) {
        this.counts = [];
        this.starts = [];
        this.widths = [];
        this.columns = [];
        this.sizes = [];
        const start = streams.start("#~");
        this.end = streams.end("#~");
        let at = start + 24;
        if (at > this.end) {
            throw new Error("Missing tables header");
        }
        for (let i: uint32 = 0; i < 64; i += 1) {
            const mask = b.byte(start + 8 + (i >> 3));
            const present = (mask & (uint32(1) << (i % 8))) !== 0;
            const count: uint32 = present ? b.long(at) : 0;
            if (present) {
                at += 4;
            }
            if (i >= 45 && present) {
                throw new Error("Unsupported metadata table");
            }
            this.counts.push(count);
        }
        for (let i: uint32 = 0; i < 45; i += 1) {
            this.starts.push(at);
            let width: uint32 = 0;
            for (const field of schema(i).split(" ")) {
                const size = this.size(field, b.byte(start + 6));
                this.columns.push(width);
                this.sizes.push(size);
                width += size;
            }
            while (this.columns.len() % 10 !== 0) {
                this.columns.push(0);
                this.sizes.push(0);
            }
            this.widths.push(width);
            if (at > this.end || this.counts[i] > (this.end - at) / width) {
                throw new Error("Invalid table extent");
            }
            at += this.counts[i] * width;
        }
    }
    private size(field: string, flags: uint32): uint32 {
        if (field === "w") {
            return 2;
        }
        if (field === "d") {
            return 4;
        }
        if (field === "s") {
            return (flags & 1) === 0 ? 2 : 4;
        }
        if (field === "g") {
            return (flags & 2) === 0 ? 2 : 4;
        }
        if (field === "b") {
            return (flags & 4) === 0 ? 2 : 4;
        }
        const parts = coded(field).split(" ");
        const tags = parseUint32(parts[0]) ?? 1;
        for (let i: uint32 = 1; i < parts.len(); i += 1) {
            if (this.counts[parseUint32(parts[i]) ?? 0] >= 65536 / tags) {
                return 4;
            }
        }
        return 2;
    }
    count(table: uint32): uint32 {
        return this.counts[table];
    }
    get(b: Bytes, table: uint32, row: uint32, column: uint32): uint32 {
        if (row === 0 || row > this.count(table) || column >= 10) {
            throw new Error("Invalid metadata reference");
        }
        const index = table * 10 + column;
        const at = this.starts[table] + (row - 1) * this.widths[table] + this.columns[index];
        if (this.sizes[index] === 0) {
            throw new Error("Invalid column");
        }
        return this.sizes[index] === 2 ? b.word(at) : b.long(at);
    }
}
