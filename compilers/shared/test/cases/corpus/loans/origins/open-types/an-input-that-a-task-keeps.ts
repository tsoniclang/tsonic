async function go(): Task<void> {}
function pass<T extends Clone>(f: (t: owned<T>) => Task<T>): void {}
export function run<T extends Clone>(): void { pass<T>(async (t) => { await go(); return move(t); }); }