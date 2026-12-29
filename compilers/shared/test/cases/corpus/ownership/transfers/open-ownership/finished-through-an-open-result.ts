async function first<T>(value: owned<Task<T>>): Task<T> { return await move(value); }
async function one(): Task<int32> { return 1; }
export async function run(): Task<int32> { return await first(one()); }