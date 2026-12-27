const n: int8 = 7;
class View implements Copyable { value: borrow<int8, x>; constructor(x: int8) { this.value = x; } }
@reference class Box { item: View; constructor(item: owned<View>) { this.item = move(item); } }
function store(v: owned<View>): View { new Box(copy(v)); return move(v); }
export function run(): int32 { const result = store(new View(n)); return int32(result.value); }