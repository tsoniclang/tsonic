function text(): string { return "() => 'c'"; }
export function run(): string { return code<() => string>({ text: comptime(text()), types: [] })(); }