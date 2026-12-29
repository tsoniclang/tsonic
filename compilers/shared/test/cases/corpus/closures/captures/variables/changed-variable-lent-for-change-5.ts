function f(a: mut<int32>): void { let k = (): void => { a = 2; }; k(); a = 3; }
export function main(): void {}