
class View implements Copyable {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
type Forward = (v: owned<View>) => View;
function pass(v: owned<View>): View { return move(v); }

        class Pair {
            left: origins<View,a>; right: origins<View,b>;
            constructor(a:owned<View>, b:owned<View>) { this.left=move(a); this.right=move(b); }
        }
        function use(f:(a:owned<Pair>,b:owned<Pair>)=>origins<Pair,{left:a;right:b}>, x:int8):void {
            f(new Pair(new View(x),new View(x)), new Pair(new View(x),new View(x)));
        }export function main(): void {}