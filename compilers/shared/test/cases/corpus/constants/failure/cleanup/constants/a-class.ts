class A { constructor() {} @drop end(this: mut<A>): void { throw new Error("x"); } }
export function run(): int32 { return 1; }