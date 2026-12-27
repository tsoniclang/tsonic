async function tick(): Task<void> {}
export async function run(): Task<void> { const t = tick(); await move(t); await move(t); }