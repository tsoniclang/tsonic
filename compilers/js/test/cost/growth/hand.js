import { Buffer } from "node:buffer";

class Writer {
    output = "";

    put(piece) {
        this.output += piece;
    }
}

export function localText(count, piece) {
    let output = "";
    for (let i = 0; i < count; i++) {
        output += piece;
    }
    return Buffer.byteLength(output);
}

export function fieldText(count, piece) {
    const writer = new Writer();
    for (let i = 0; i < count; i++) {
        writer.put(piece);
    }
    return Buffer.byteLength(writer.output);
}
