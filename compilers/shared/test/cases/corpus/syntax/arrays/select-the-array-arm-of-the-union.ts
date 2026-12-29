function read(value: string | int32[2]): int32 {
    if (is<string>(value)) return 0;
    return value[1];
}
export function run(): int32 { return read([1, 7]); }