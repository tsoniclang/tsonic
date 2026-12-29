function g<T>(): uint32 { const x: T | null = null; return 1; }
function h<T>(): uint32 { return g<T>(); }
function t(): uint32 { return h<void>(); }
export function run(): uint32 { return comptime(t()) === 1 ? 1 : 2; }
export function then(): uint32 { return true; }