const BIG: boolean = true;
const n = BIG ? 2 : 5;
function show(n: int32): string { return "int"; }
function show(n: uint32): string { return "uint"; }
function size<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): string {
    const result = size<n>();
    return show(n);
}