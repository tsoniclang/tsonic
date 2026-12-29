function bad(): void { throw new Error("a"); }
class Q { readonly x: int32; constructor(q: boolean) { try { bad(); } finally { return; } } }
export function main(): void {}