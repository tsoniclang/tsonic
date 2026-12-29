class A { @drop a(this: mut<A>): void {} @finish b(this: owned<A>): void {} }
export function main(): void {}