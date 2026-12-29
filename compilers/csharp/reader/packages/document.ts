import { Bytes, Cursor } from "./bytes";
import { Streams } from "./streams";
import { Tables } from "./tables";

export class Document {
    readonly bytes: Bytes;
    readonly streams: Streams;
    readonly tables: Tables;
    readonly nested: Map<uint32, uint32>;
    constructor(data: owned<uint8[]>) {
        let bytes = new Bytes(move(data));
        let streams = new Streams(bytes);
        let tables = new Tables(bytes, streams);
        let nested = new Map<uint32, uint32>();
        for (let i: uint32 = 1; i <= tables.count(41); i += 1) {
            nested.set(tables.get(bytes, 41, i, 0), tables.get(bytes, 41, i, 1));
        }
        this.nested = move(nested);
        this.tables = move(tables);
        this.streams = move(streams);
        this.bytes = move(bytes);
    }
    count(table: uint32): uint32 {
        return this.tables.count(table);
    }
    get(table: uint32, row: uint32, column: uint32): uint32 {
        return this.tables.get(this.bytes, table, row, column);
    }
    text(table: uint32, row: uint32, column: uint32): string {
        const index = this.get(table, row, column);
        if (index === 0) {
            return "";
        }
        const start = this.streams.start("#Strings");
        const end = this.streams.end("#Strings");
        if (index >= end - start) {
            throw new Error("Invalid string heap offset");
        }
        return this.bytes.text(start + index, end);
    }
    blob(index: uint32): origins<Cursor, this> {
        const start = this.streams.start("#Blob");
        const end = this.streams.end("#Blob");
        if (index >= end - start) {
            throw new Error("Invalid blob offset");
        }
        let cursor = new Cursor(this.bytes, start + index, end);
        const size = cursor.number();
        if (size > end - cursor.at) {
            throw new Error("Invalid blob size");
        }
        return new Cursor(this.bytes, cursor.at, cursor.at + size);
    }
    limit(table: uint32, row: uint32, column: uint32, target: uint32): uint32 {
        const end = this.count(target) + 1;
        const limit = row < this.count(table) ? this.get(table, row + 1, column) : end;
        const first = this.get(table, row, column);
        if (first === 0 || first > limit || limit > end) {
            throw new Error("Invalid member range");
        }
        return limit;
    }
}
