async function work(): Task<void> {}
export async function main(): Task<Task<void>> { return work(); }