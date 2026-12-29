function t(): uint32 { return h<void>(); }
function h<T>(): uint32 { return g<T>(); }
function g<T>(): uint32 { const x: T | null = null; return 1; }
export function run(): uint32 { return comptime(t()); }
export function then(): uint32 { return true; }