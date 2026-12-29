class A { @drop end(this: mut<A>): void {} early(this: mut<A>): void { this.end(); } }
export function main(): void {}