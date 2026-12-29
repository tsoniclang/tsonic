class A<T> { constructor() {} @drop end(this: mut<A<T>>): void { throw new Error("x"); } }
export function run(): int32 { return 1; }