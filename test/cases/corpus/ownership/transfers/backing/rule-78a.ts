async function tick(): Task<void> {}
export async function run(m: owned<Mutex<int32>>): Task<void> { { using g = m.lock(); } await tick(); }