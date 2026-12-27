async function pause(): Task<void> {}
export async function run(l: owned<Mutex<int32[]>>): Task<void> { using g = l.lock(); for (const n of g.value) await pause(); }