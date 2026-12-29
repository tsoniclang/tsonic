function make(size: uint32): () => uint32 { return () => 1; }
function held(size: uint32): { f: () => uint32 } { return { f: () => 1 }; }
export function run(): void {
    const f = comptime(make(1));
    const g = comptime(held(1));
}