class Holder<T extends Copyable> { n: int32; constructor() { this.n = 1; } }
function made(): int32 { return new Holder<int32>().n; }
export function run(): int32 { return made(); }