function read<T extends ImplicitlyCopyable>(x: T | uint8): T {
    if (is<T>(x)) return x;
    throw new Error("byte");
}
export function run(flag: boolean): int32 { if (flag) return read(-1); return read(256); }