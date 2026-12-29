function message(): string { try { throw new Error("sample"); } catch (e) { return e.message; } }
const expected = comptime(message());
export function run(): string { return expected + message(); }
