function run(k: () => void): void { k(); }
function f(k: mut<() => void>): void { run(k); }
export function main(): void {}