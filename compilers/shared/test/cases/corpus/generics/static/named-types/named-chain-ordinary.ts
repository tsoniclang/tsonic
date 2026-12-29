const BIG: boolean = true;
function show(n: int32): string { return "int"; }
function show(n: uint32): string { return "uint"; }
function size<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): string {
    const a = BIG ? 2 : 5; const b = a;
    return show(a) + show(b);
}