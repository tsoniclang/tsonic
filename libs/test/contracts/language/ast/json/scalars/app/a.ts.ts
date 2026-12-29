import { parse, stringify } from "./json.ts";
export function scalarBoolean(): string {
    const v = parse<boolean>("true");
    return stringify<boolean>(v);
}
export function scalarInt8(): string {
    const v = parse<int8>("-128");
    return stringify<int8>(v);
}
export function scalarUint8(): string {
    const v = parse<uint8>("255");
    return stringify<uint8>(v);
}
export function scalarInt16(): string {
    const v = parse<int16>("-32768");
    return stringify<int16>(v);
}
export function scalarUint16(): string {
    const v = parse<uint16>("65535");
    return stringify<uint16>(v);
}
export function scalarInt32(): string {
    const v = parse<int32>("-2147483648");
    return stringify<int32>(v);
}
export function scalarUint32(): string {
    const v = parse<uint32>("4294967295");
    return stringify<uint32>(v);
}
export function scalarInt64(): string {
    const v = parse<int64>("9007199254740993");
    return stringify<int64>(v);
}
export function scalarUint64(): string {
    const v = parse<uint64>("18446744073709551615");
    return stringify<uint64>(v);
}
export function scalarFloat32(): string {
    const v = parse<float32>("0.1");
    return stringify<float32>(v);
}
export function scalarFloat64(): string {
    const v = parse<float64>("-0");
    return stringify<float64>(v);
}
export function scalarString(): string {
    const v = parse<string>("\"bird\"");
    return stringify<string>(v);
}
export function scalarNull(): string {
    const v = parse<null>("null");
    return stringify<null>(v);
}
export function escaped(): string {
    const v = parse<string>("\"say \\\"hi\\\" \\\\ \\t\\n\\r\\u0001\\uD83D\\uDE00\\/\"");
    return stringify<string>(v);
}