async function pause(): Task<void> {}
export async function run(l: string[]): Task<void> { for (const s of l) await pause(); }