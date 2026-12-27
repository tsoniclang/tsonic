function weak(): Weak<int32> { const owner = new Shared<int32>(9); return owner.weak(); }
export function run(): boolean { const w = weak(); return w.upgrade() === null; }