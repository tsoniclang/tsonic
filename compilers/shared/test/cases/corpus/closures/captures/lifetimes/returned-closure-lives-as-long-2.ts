function f(): () => int32 { let n = 1; return move(() => n); }
export function main(): void {}