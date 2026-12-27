function put<T extends ImplicitlyCopyable>(xs: T[], x: T): void { }
export function run(): void { put([1, 300], uint8(1)); }