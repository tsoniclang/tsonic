function change(k: mut<() => void>): void { k(); }
function f(): void { let n = 1; change((): void => { n = 2; }); n = 3; }
export function main(): void {}