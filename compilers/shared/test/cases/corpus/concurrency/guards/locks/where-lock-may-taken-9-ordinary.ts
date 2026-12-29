async function pau(): Task<int32> { return 1; }
async function f<T extends Send>(t: owned<T>): Task<T> { await pau(); return move(t); }
export function main(): void {}
function request(v: owned<int32>): Task<int32> { return f<int32>(move(v)); }
