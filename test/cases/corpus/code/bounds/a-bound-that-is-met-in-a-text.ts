class Holder<T extends Copyable> { n: int32; constructor() { this.n = 1; } }
export function run(): int32 { return code<() => int32>({ text: "() => new Holder<int32>().n", types: [] })(); }