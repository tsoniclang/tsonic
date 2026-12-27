class Cat { constructor() {} }
class Holder<T extends Copyable> { n: int32; constructor() { this.n = 1; } }
function made(): int32 { return new Holder<Cat>().n; }
export function run(): int32 { return made(); }