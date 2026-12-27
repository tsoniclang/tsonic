class View implements Copyable { value: borrow<int8, x>; constructor(x: int8) { this.value = x; } }
@reference class Box { item: View; constructor(item: owned<View>) { this.item = move(item); } }
function use(f: (v: owned<View>, fn: () => int32) => origins<View, v>): void {}
export function run(): void { use(v => { new Box(copy(v)); return move(v); }); }