import { byteCount } from "common:text";

class Writer {
    output: string;
    constructor() {
        this.output = "";
    }
    put(this: mut<Writer>, piece: string): void {
        this.output += piece;
    }
}

export function localText(count: int32, piece: string): uint32 {
    let output = "";
    for (let i: int32 = 0; i < count; i += 1) {
        output += piece;
    }
    return output.byteCount();
}

export function fieldText(count: int32, piece: string): uint32 {
    let writer = new Writer();
    for (let i: int32 = 0; i < count; i += 1) {
        writer.put(piece);
    }
    return writer.output.byteCount();
}
