function suffix(c: boolean): string { if (c) throw new Error("suffix"); return "!"; }
export function run(c: boolean): string {
    let s = "old";
    try { s = s + suffix(c); } catch { return s; }
    return s;
}