function part(fail: boolean): string { if (fail) throw new Error("part"); return "done"; }
export function run(fail: boolean): string {
    let s = "start";
    try { s += part(fail); } catch { return s; }
    return s;
}