function a() { const f = () => b(); return f(); }
function b() { return a(); }
export function run(): int32 { return 1; }