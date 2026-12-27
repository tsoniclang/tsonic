const text = comptime(new Error("a").message);
export function run(): string { return text; }