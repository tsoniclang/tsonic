class A { @drop end(this: mut<A>): void {} } function f(x: mut<A>): void { const g = x.end; }
export function main(): void {}