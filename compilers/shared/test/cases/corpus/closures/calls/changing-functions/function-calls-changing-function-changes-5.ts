function f(k: mut<() => void>): void { let j = (): void => k(); j(); }
export function main(): void {}