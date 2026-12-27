async function pause(): Task<int32> { return 1; }
async function map<T extends Movable & Sendable, U extends Movable & Sendable>(item: owned<T>, f: (item: owned<T>) => Task<U>): Task<U> { const task = f(move(item)); return await move(task); }
export async function run(): Task<string> { return await map(3, async (n): Task<string> => { const text = `${n}`; await pause(); return text; }); }