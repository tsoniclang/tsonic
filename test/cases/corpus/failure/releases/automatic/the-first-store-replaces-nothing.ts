class Job { readonly work: Task<void> | null; constructor(work: owned<Task<void>>) { try { this.work = move(work); } catch (e) { this.work = null; } } }
export function run(): void {}