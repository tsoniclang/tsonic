function call(run: () => void): int32 { run(); return 2; }
function noop(): void {}
function stop(): never { throw new Error("fallback"); }
export function run(): int32 { return comptime(call([(null ?? noop) ?? stop()][0])); }