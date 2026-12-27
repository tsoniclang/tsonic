function run(k: () => void): void { k(); }
function make(): () => void { throw new Error("a"); }
function f(): void { let k = (): void => {}; try { k = make(); } finally { run(k); } }
export function main(): void {}