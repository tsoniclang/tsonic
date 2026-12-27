async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(all: owned<Mutex<int32>>): Task<void> { using held = all.lock(); for await (const n of rows()) {} }