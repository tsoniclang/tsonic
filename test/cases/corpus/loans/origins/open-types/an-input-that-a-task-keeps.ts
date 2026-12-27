async function go(): Task<void> {}
function pass<T extends Copyable>(f: (t: owned<T>) => Task<T>): void {}
export function run<T extends Copyable>(): void { pass<T>(async (t) => { await go(); return move(t); }); }