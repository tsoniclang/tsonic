
class View implements Copyable {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
type Forward = (v: owned<View>) => View;
function pass(v: owned<View>): View { return move(v); }

@reference class Box {
    item: View;
    constructor(item: owned<View>) { this.item = move(item); }
}
function store(v: owned<View>): View {
    new Box(copy(v));
    return move(v);
}
function f():Forward { return relay; } function relay(x:owned<View>):View { return store(move(x)); }export function main(): void {}