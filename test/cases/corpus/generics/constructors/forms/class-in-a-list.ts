class One<T> { one: T; constructor(one: owned<T>) { this.one = move(one); } }
class Box<T> { items: One<T>[]; constructor() { this.items = []; } }
class Holder { box: Box<int32>; constructor(box: owned<Box<int32>>) { this.box = move(box); } }
function same(a: owned<Box<int32>>): Box<int32> { return move(a); }
function pick(a: owned<Box<int32>>, b: owned<Box<int32>>, first: boolean): Box<int32> { if (first) return move(a); return move(b); }
function through<U>(a: owned<Box<U>>): Box<U> { return move(a); }
function store(all: mut<Box<int32>[]>, a: owned<Box<int32>>): void { all.push(move(a)); }
function field(h: mut<Holder>, a: owned<Box<int32>>): void { h.box = move(a); }
function value(a: Box<int32>): int32 { return a.items[0].one; }
export function run(n: int32): int32 {
    let a = new Box<int32>(); a.items.push(new One<int32>(n)); let b = new Box<int32>(); b.items.push(new One<int32>(n + 1));
    let all: Box<int32>[] = []; store(all, pick(same(move(a)), move(b), n > 5));
    let h = new Holder(new Box<int32>()); let c = new Box<int32>(); c.items.push(new One<int32>(10 * n)); field(h, through<int32>(move(c)));
    return value(all[0]) + value(h.box);
}