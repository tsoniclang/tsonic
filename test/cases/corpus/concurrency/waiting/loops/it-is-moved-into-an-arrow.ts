async function pause(): Task<void> {}
export async function run(): Task<void> { const l: string[] = ["a"]; for (const n of l) { const f = move((): uint32 => l.count); await pause(); f(); break; } }