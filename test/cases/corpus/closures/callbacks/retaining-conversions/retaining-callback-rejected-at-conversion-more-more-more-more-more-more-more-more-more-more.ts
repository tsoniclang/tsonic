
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

        function a(v:owned<View>):View { return b(move(v)); }
        function b(v:owned<View>):View {
            if (v.value === 0) return a(move(v));
            return store(move(v));
        }
        function f():Forward { return a; }export function main(): void {}