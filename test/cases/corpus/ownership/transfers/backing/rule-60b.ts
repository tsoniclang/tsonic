@reference class Keep { k: () => uint32; constructor(k: owned<() => uint32>) { this.k = move(k); } }
export function run(): void { let xs: string[] = ["one"]; const w = new Keep(() => xs.count); }