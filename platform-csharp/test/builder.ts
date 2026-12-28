import { Char } from "System";

function add(result: mut<string>, code: uint32): void {
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) throw new Error("invalid scalar");
    result += Char.ConvertFromUtf32(int32(code));
}

function refused(result: mut<string>, code: uint32): void {
    try { add(result, code); }
    catch { return; }
    throw new Error("accepted an invalid scalar");
}

function build(full: boolean): string {
    let result = "";
    if (full) {
        add(result, 0);
        add(result, 0x1f600);
        refused(result, 0xd800);
        refused(result, 0xdfff);
        refused(result, 0x110000);
        add(result, 65);
    }
    return move(result);
}

export function main(): void {
    if (!build(false).isEmpty || build(true) !== "\x00😀A") throw new Error("scalar builder");
}
