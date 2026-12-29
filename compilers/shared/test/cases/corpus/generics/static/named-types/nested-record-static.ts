const BIG: boolean = true;
function show(n: int32): string { return "int"; }
function show(n: uint32): string { return "uint"; }
function size<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): string {
    const info = { frame: { width: BIG ? 2 : 5 } };
    const a = new int32[info.frame.width]();
    return show(info.frame.width);
}