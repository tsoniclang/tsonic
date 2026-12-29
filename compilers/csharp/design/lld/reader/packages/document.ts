import { design } from "../../design.js";
import { Bytes, Cursor } from "./bytes";
import { Streams } from "./streams";
import { Tables } from "./tables";

export class Document {
    readonly bytes: Bytes;
    readonly streams: Streams;
    readonly tables: Tables;
    readonly nested: Map<uint32, uint32>;
    constructor(data: owned<uint8[]>) {
        design();
    }
    count(table: uint32): uint32 {
        design();
    }
    get(table: uint32, row: uint32, column: uint32): uint32 {
        design();
    }
    text(table: uint32, row: uint32, column: uint32): string {
        design();
    }
    blob(index: uint32): origins<Cursor, this> {
        design();
    }
    limit(table: uint32, row: uint32, column: uint32, target: uint32): uint32 {
        design();
    }
}
