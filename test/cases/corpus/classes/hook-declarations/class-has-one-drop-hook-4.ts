class A { @finish b(this: owned<A>): void {} @drop a(this: mut<A>): void {} }
export function main(): void {}