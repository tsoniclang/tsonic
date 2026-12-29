class Box { work: Task<void> | null; constructor() { this.work = null; } }
class Job { readonly size: int32; constructor(box: owned<Box>) { try { const mine = move(box); this.size = 1; } catch (e) { this.size = 0; } } }
export function run(): void {}