const BIG: boolean = true;
function show(n: int32): string { return "int"; }
function show(n: uint32): string { return "uint"; }
export function run(): string {
    const n = BIG ? 2 : 5; const m = BIG ? 2 : 5;
    const a = new int32[m]();
    return show(n) + show(m);
}