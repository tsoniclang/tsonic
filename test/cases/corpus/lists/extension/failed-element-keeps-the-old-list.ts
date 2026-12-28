function part(fail: boolean): string { if (fail) throw new Error("missing"); return "tail"; }
export function run(fail: boolean): string {
    let a: string[] = ["head"];
    try { a = [...a, part(fail)]; } catch { return `${a.len()}:${a[0]}`; }
    return `${a.len()}:${a[0]}:${a[1]}`;
}