class A { constructor() {} @drop async end(this: mut<A>): Task<void> {} }
export function run(): void {}