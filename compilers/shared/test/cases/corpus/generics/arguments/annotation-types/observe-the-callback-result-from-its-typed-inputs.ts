function f(value: (flag: boolean, value: string | null) => string | null, flag: boolean): string {
    return value(flag, null) ?? "absent";
}
function choose(flag: boolean, value: string | null): string | null {
    if (flag && value === null) return "yes";
    return null;
}
export function run(flag: boolean): string { return f(choose, flag); }