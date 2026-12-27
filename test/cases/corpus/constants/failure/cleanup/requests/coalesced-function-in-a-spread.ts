function call(run: () => void): int32 { run(); return 2; }
function noop(): void {}
export function run(): int32 { return comptime(call([...[(null ?? noop) ?? noop]][0])); }