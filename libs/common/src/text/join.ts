import { Builder } from "./builder";

export function joinBytes(parts: Slice<uint8[]>): uint8[] {
    let total: uint32 = 0;
    for (const part of parts) {
        if (part.len() > 4294967295 - total) {
            throw new Error("ERR_OUT_OF_RANGE: The buffer is too large");
        }
        total += part.len();
    }
    let result: uint8[] = [];
    result.reserve(total);
    for (const part of parts) {
        for (const byte of part) {
            result.push(byte);
        }
    }
    return move(result);
}

export function join(this: Slice<string>, separator: string): string {
    let result = new Builder();
    let first = true;
    for (const part of this) {
        if (!first) {
            result.add(separator);
        }
        result.add(part);
        first = false;
    }
    return move(result).finish();
}
