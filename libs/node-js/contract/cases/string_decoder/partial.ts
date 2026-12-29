import { startsWith, toBytes } from "common:text";
import { StringDecoder } from "node:string_decoder";
import { stdout } from "node:process";

function split(text: string): void {
    const data = text.toBytes();
    const empty: uint8[] = [];
    for (let i: uint32 = 1; i < data.len(); i += 1) {
        let decoder = new StringDecoder();
        if (decoder.write(data.slice(0, i)) !== "") throw new Error("unfinished scalar");
        if (decoder.write(empty) !== "") throw new Error("empty chunk");
        if (decoder.end(data.slice(i, data.len())) !== text) throw new Error("scalar tail");
        if (decoder.write(data) !== text || decoder.end() !== "") throw new Error("reuse");
    }
}

function chunks(): void {
    split("é");
    split("€");
    split("😀");
    const malformed: uint8[] = [0x61, 0xFF, 0x62];
    const invalidPartial: uint8[] = [0xFF, 0xE2, 0x82];
    const prefixFragment: uint8[] = [0x61, 0xE2, 0x82];
    const tail: uint8[] = [0xAC];
    let decoder = new StringDecoder();
    if (decoder.write(malformed) !== "a�b") throw new Error("invalid middle");
    if (decoder.write(invalidPartial) !== "�" || decoder.end() !== "�") throw new Error("invalid prefix");
    if (decoder.write(prefixFragment) !== "a" || decoder.end(tail) !== "€") throw new Error("partial after text");
}

export function main(): void {
    chunks();
    let decoder = new StringDecoder();
    const head: uint8[] = [0, 0xE2, 0x82, 0];
    const tail: uint8[] = [0xAC];
    if (decoder.write(head.slice(1, 3)) !== "") throw new Error("partial");
    if (decoder.end(tail) !== "€") throw new Error("end");
    if (decoder.write(head.slice(1, 3)) !== "" || decoder.end() !== "�") throw new Error("flush");
    let hex = new StringDecoder("HEX");
    if (hex.end(tail) !== "ac") throw new Error("encoding");
    try { new StringDecoder("unknown-codec"); }
    catch (error) { if (error.message.startsWith("ERR_UNKNOWN_ENCODING:")) stdout().write("decoder ok\n"); }
}
