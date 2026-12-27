function run(k: () => void): void { k(); }
function change(k: mut<() => void>): void { k(); }
function f(): void { let k = (): void => {}; try { change(k); } finally { run(k); } }
export function main(): void {}