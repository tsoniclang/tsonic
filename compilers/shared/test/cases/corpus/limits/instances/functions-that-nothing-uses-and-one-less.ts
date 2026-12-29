function twice<N extends comptime<int32>>(): int32 { return comptime(N * 2); }
export function a(): int32 { return twice<1>(); }
function b(): int32 { return 2; }
function c(): int32 { return 3; }