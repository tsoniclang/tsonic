class I<N extends comptime<int32>> { static readonly name: string = `n${N}`; constructor() {} go(): string { return I.name; } }
export function run(): string { return new I<4>().go(); }