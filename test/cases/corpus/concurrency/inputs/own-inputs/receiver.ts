async function pause(): Task<int32> { return 1; }
export class C implements Copy { k: int32; constructor() { this.k = 1; } async f(): Task<int32> { const a = await pause(); return a + this.k; } }