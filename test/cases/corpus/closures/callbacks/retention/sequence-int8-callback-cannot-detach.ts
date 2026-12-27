class View implements Copyable {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
type Forward = (v: owned<View>) => View;
function pass(v: owned<View>): View { return move(v); }
function use(f:(v:owned<View>)=>Sequence<int8>, x:int8):void { f(new View(x)); }export function main(): void {}