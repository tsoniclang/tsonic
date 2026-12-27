function one(): int32 { return 1; }
function f(): int32 { try { return one(); } catch (e) { } }
export function main(): void {}