class Job { readonly size: int32; constructor(items: mut<Task<void>[]>) { try { items.clear(); this.size = 1; } catch (e) {} } }
export function run(): void {}