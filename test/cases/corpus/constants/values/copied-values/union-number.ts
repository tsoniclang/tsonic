function make(): (Error | int32)[1] { return [5]; }
export function run(): int32 {
    const value = comptime(make()[0]);
    if (is<int32>(value)) return value;
    return -1;
}