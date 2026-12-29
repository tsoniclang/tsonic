function q<N extends comptime<uint32>>(): uint32 { return N; }
function take(n: owned<uint32>): void {}
export function run(): void { const n: uint32 = 2; while (true) { const f = (): void => { q<n>(); }; f(); take(move(n)); } }