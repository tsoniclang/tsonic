function* one(): Sequence<int32> { yield 1; }
class Job { readonly size: int32; constructor() { try { for (const item of one()) { this.size = item; break; } } catch (e) { this.size = 0; } } }
export function run(): void {}