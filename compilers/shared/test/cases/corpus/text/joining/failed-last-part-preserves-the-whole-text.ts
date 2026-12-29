function part(fail: boolean): string { if (fail) throw new Error("part"); return "done"; }
export function run(fail: boolean): string {
    let s = "before";
    try { s = s + "/" + part(fail); } catch { return "caught " + s; }
    return s;
}