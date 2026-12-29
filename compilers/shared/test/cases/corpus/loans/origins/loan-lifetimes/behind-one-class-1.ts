class N { v: int32; up: mut<N, up>; constructor(v: int32, up: mut<N>) { this.v = v; this.up = up; } }
export function f(head: N): int32 { return head.up.up.up.up.v; }