import { add } from "common:checked";

class View implements Clone {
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
    new Box(v.clone());
    return move(v);
}

        function fail(v:owned<View>):View {
            new Box(v.clone());
            try { add(v.value, 1); } catch (error) { throw move(error); }
            return move(v);
        }
        function f():Forward { return fail; }export function main(): void {}