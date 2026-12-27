function q<N extends comptime<uint32>>(): uint32 { return N; }
function take(n: owned<uint32>): void {}
export function run(): void { const n: uint32 = 2; take(move(n)); const f = (): void => { const g = (): void => { q<n>(); }; }; f(); }