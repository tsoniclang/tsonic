function compute(): string {
    let row: (int32 | string)[] = [1, "x"];
    const last = row.pop();
    if (last === null || row.count !== 1) return "wrong count";
    return is<string>(last) ? last : "wrong member";
}
const result = compute();
export function run(): string { return result; }