class A { n: Task<int32>; constructor(n: owned<Task<int32>>) { this.n = move(n); } async f(): borrow<Task<int32>, this> { return this.n; } }
export function run(): void {}