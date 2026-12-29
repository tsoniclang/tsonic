function put<T extends Copy>(xs: T[], x: T): void { }
export function run(): void { put([1, 2], "a"); }