function fail(bad: boolean): string { if (bad) throw new Error("later"); return "!"; }
function take(x: owned<string>, suffix: owned<string>): string { return x + suffix; }
function work(next: owned<string | null>, bad: boolean): string {
    if (next === null) return "missing";
    return take(next, fail(bad));
}
export function run(text: string, bad: boolean): string {
    try { return work(text + text, bad); } catch { return "failed"; }
}