export async function run<T>(items: owned<AsyncSequence<T>>): Task<void> { for await (const item of move(items)) {} }
function request(v: owned<AsyncSequence<int32>>): Task<void> { return run<int32>(move(v)); }
