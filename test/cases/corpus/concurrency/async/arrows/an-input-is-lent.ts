async function pause(): Task<int32> { return 1; }
class A { n: int32; constructor() { this.n = 1; } }
async function use(f: (a: A) => Task<int32>): Task<int32> { const task = f(new A()); return await move(task); }
export async function run(): Task<int32> { return await use(async (a: A): Task<int32> => { await pause(); return a.n; }); }