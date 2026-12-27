function f(value: (flag: boolean, value: string | null) => string | undefined, flag: boolean): string {
    return value(flag, null) ?? "absent";
}
function choose(flag: boolean, value: string | null): string | undefined {
    if (flag && value === null) return "yes";
    return undefined;
}
export function run(flag: boolean): string { return f(choose, flag); }