class Bad { @drop end(this: mut<Bad>): void { throw new Error("drop"); } }
export function run(): void { const value = comptime(({ err: new Bad(), v: 3 }).v); }