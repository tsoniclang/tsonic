export const fixed = `import { stop } from "./failure";

export function unsigned(data: Slice<uint8>, at: uint32, width: uint32): uint64 {
    if (width > 8 || at > data.count || width > data.count - at) stop("Invalid result width");
    let n: uint64 = 0;
    for (let i: uint32 = 0; i < width; i += 1) n |= uint64(data[at + i]) << (8 * i);
    return n;
}

export function signed(data: Slice<uint8>, at: uint32, width: uint32): int64 {
    const bits = unsigned(data, at, width);
    const high = uint64(1) << (width * 8 - 1);
    if ((bits & high) === 0) return int64(bits);
    return -1 - int64((high - 1) - (bits - high));
}

export function flag(data: Slice<uint8>, at: uint32): boolean {
    const value = unsigned(data, at, 1);
    if (value > 1) stop("Invalid Boolean from shared service");
    return value !== 0;
}

export function padding(data: Slice<uint8>, first: uint32): void {
    for (let i = first; i < data.count; i += 1) {
        if (data[i] !== 0) stop("Nonzero padding from shared service");
    }
}
`;

export function expression(result, at) {
    const read = result.kind.startsWith("int") ? "signed" : "unsigned";
    const word = read + "(reply, " + at + ", " + result.width + ")";
    switch (result.kind) {
        case "boolean": return "flag(reply, " + at + ")";
        case "int64": case "uint64": return word;
        case "float32": return "floatOf32(uint32(" + word + "))";
        case "float64": return "floatOf64(" + word + ")";
        default: return result.kind + "(" + word + ")";
    }
}

export function zeroed(size) {
    return "let reply: uint8[" + size + "] = [" + Array(size).fill("0").join(", ") + "];";
}

export function fixedResult(result) {
    const lines = [
        "if (status !== 0) unexpected(status, reply);",
        "padding(reply, " + result.width + ");"
    ];
    if (result.kind !== "void") lines.push("return " + expression(result, 0) + ";");
    return lines;
}
