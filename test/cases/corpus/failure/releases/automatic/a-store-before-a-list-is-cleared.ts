class Job { readonly size: int32; constructor(items: mut<Task<void>[]>) { try { this.size = 1; items.clear(); } catch (e) { this.size = 0; } } }
export function run(): void {}