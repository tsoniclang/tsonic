import { design } from "../../design.js";
import { Bytes } from "./bytes";
import { Streams } from "./streams";

export class Tables {
    readonly end: uint32;
    constructor(b: Bytes, streams: Streams) {
        design();
    }
    count(table: uint32): uint32 {
        design();
    }
    get(b: Bytes, table: uint32, row: uint32, column: uint32): uint32 {
        design();
    }
}
