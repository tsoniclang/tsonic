export async function set(x: mut<int32>): Task<void> { x = 31; }
export async function read(): Task<int32> { let x: int32 = 3; await set(x); return x; }