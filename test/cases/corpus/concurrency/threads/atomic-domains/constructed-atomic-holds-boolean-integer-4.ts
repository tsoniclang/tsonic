function f<T extends ImplicitlyCopyable>(x: T): void { const a = new Atomic<T>(copy(x)); }
export function main(): void {}