function show(n: int32): string { return "int"; }
function show(n: uint32): string { return "uint"; }
function size<N extends comptime<uint32>>(): uint32 { return N; }
function width(): int32 { return 7; }
export function run(): string {
    const n = width();
    const result = size<n>();
    return show(n);
}