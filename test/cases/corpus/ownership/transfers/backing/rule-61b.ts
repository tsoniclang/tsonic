@reference class Keep { k: () => uint32; constructor(k: owned<() => uint32>) { this.k = move(k); } }
function now(f: owned<() => uint32>): void { const w = new Keep(move(f)); }
export function run(): void { let xs: string[] = ["one"]; now(() => xs.count); }