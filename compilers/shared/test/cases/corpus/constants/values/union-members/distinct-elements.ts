const values: (int32 | string)[2] = [2, "a"];
function count(): int32 {
    const first = values[0];
    const last = values[1];
    if (!is<int32>(first) || !is<string>(last)) return -1;
    return last === "a" ? first : 0;
}
export function run(): int32 { return comptime(count()); }