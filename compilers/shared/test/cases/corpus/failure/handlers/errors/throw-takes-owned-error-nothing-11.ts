function f(flag: boolean): void { throw flag ? new Error("a") : new Error("b"); }
export function main(): void {}