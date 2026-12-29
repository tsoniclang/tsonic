import { design } from "../../design.js";

export class Bytes {
    readonly data: uint8[];
    readonly size: uint32;
    constructor(data: owned<uint8[]>) {
        design();
    }
    check(at: uint32, length: uint32): void {
        design();
    }
    byte(at: uint32): uint32 {
        design();
    }
    word(at: uint32): uint32 {
        design();
    }
    long(at: uint32): uint32 {
        design();
    }
    text(at: uint32, end: uint32): string {
        design();
    }
}

export class Cursor {
    readonly bytes: borrow<Bytes, bytes>;
    at: uint32;
    readonly end: uint32;
    constructor(bytes: Bytes, start: uint32, end: uint32) {
        design();
    }
    take(this: mut<Cursor>): uint32 {
        design();
    }
    number(this: mut<Cursor>): uint32 {
        design();
    }
}
