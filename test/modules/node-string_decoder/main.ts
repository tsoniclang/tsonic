import { StringDecoder } from "node:string_decoder";

export function main(): void {
    let decoder = new StringDecoder("utf8");
    const a: uint8[] = [195];
    const b: uint8[] = [169];
    if (decoder.write(a.slice(0)) !== "") throw new Error("partial");
    if (decoder.end(b.slice(0)) !== "é") throw new Error("complete");
}
