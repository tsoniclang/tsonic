function one(): int32 { return 1; }
function f(): int32 { try { if (false && one() === 1) { } return 1; } catch (e) { } }
export function main(): void {}