export function f(): string { return comptime(g()); }
function g(): string { return "x"; }