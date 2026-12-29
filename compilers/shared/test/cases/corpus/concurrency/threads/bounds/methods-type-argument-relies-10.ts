async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const s = new S2(); await pau(); return 1; }
class S2 { k: () => void; constructor() { this.k = (): void => {}; } }
export function main(): void {}