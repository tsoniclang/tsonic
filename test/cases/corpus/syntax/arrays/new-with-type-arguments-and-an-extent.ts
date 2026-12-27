class Box<T> { n: T | null; constructor() { this.n = null; } }
export function run(): void { const a = new (Box<int32> | null)[2](); const b = new Box<int32>(); }