class A { index: int32; constructor(index: int32) { this.index = index; } }
class B { name: string; constructor(name: string) { this.name = name; } }
class C { number: int32; constructor(number: int32) { this.number = number; } }
class D { readonly left: int32; readonly right: int32; constructor(n: int32) { this.left = n; this.right = n; } }
type Operand = A | B | C | D;

class Holder {
    items: Operand[];
    one: Operand;
    constructor(items: owned<Operand[]>, one: owned<Operand>) { this.items = move(items); this.one = move(one); }
}

function kind(value: Operand): int32 {
    if (is<A>(value)) { return 100 + value.index; }
    if (is<B>(value)) { return value.name === "a" ? 201 : value.name === "ab" ? 202 : value.name === "abc" ? 203 : 204; }
    return is<C>(value) ? 300 + value.number : 400 + value.left + value.right;
}

function last(items: Operand[]): int32 { return kind(items[items.len() - 1]); }

function append(items: mut<Operand[]>, value: owned<Operand>): void { items.push(move(value)); }

async function later(n: int32): Task<Operand> { return new A(n); }

export function run(way: int32, first: boolean): int32 {
    let items: Operand[] = [new D(1)];
    if (way === 0) { items.push(new A(3)); return last(items); }
    if (way === 1) { const listed: Operand[] = [new A(4), new B("ab"), new C(5)]; return kind(listed[0]) * 1000 + kind(listed[1]) + kind(listed[2]); }
    if (way === 2) { const a = new A(6); append(items, move(a)); return last(items); }
    if (way === 3) { const c = new C(7); items.push(move(c)); return last(items); }
    if (way === 4) { items.push(first ? new A(8) : new B("abc")); return last(items); }
    if (way === 5) { let holder = new Holder([new B("a")], new A(9)); holder.one = new C(1); holder.items.push(new A(2)); return kind(holder.one) * 1000 + last(holder.items); }
    if (way === 6) { items[0] = new B("abcd"); return kind(items[0]); }
    if (way === 7) { items.insert(0, new C(9)); return kind(items[0]) * 1000 + last(items); }
    const old = replace(items[0], new A(5));
    return kind(old) * 1000 + kind(items[0]);
}

export async function wait(n: int32): Task<int32> { const got = await later(n); return kind(got); }
