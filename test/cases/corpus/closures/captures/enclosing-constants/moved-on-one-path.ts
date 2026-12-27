function q<N extends comptime<uint32>>(): uint32 { return N; }
function take(n: owned<uint32>): void {}
export function run(b: boolean): void { const n: uint32 = 2; if (b) take(move(n)); const f = (): void => { q<n>(); }; f(); }