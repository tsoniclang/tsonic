function f<T extends ImplicitlyCopyable>(a: mut<T>, b: T): void { a = b; }
export function main(): void {}