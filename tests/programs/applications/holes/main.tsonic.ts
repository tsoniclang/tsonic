// Fields that a move leaves empty and a write fills again.
import { print } from "./console.js";
import { deeper } from "./deeper.js";

class B {
    rows: string[];
    constructor(t: string) {
        this.rows = [t];
    }
}
function size(b: owned<B>): uint32 {
    return b.rows.len();
}
class F {
    b: B;
    o: B | null;
    n: uint32;
    constructor() {
        this.b = new B("first");
        this.o = new B("other");
        this.n = 0;
    }
    d(this: owned<F>): string {
        const b = move(this.b);
        this.b = new B("d1");
        this.b = new B("d2");
        this.n += size(move(b));
        return this.b.rows[0];
    }
    e(this: owned<F>): uint32 {
        const b = move(this.b);
        this.b = new B("e");
        return size(move(b)) + this.b.rows.len();
    }
    f(this: owned<F>, when: boolean): uint32 {
        let n: uint32 = 0;
        if (when) {
            n = size(move(this.b));
        }
        this.b = new B("f");
        return n;
    }
    g(this: owned<F>): F {
        const o = move(this.o);
        this.o = new B("g");
        if (o !== null) {
            this.n += 1;
        }
        return move(this);
    }
}
function local(when: boolean): string {
    let f = new F();
    if (when) {
        const b = move(f.b);
        f.b = new B("l");
        return `${size(move(b))} ${f.b.rows[0]}`;
    }
    const n = size(move(f.b));
    f.b = new B(`m${n}`);
    return f.b.rows[0];
}
export function main(): void {
    let f = new F();
    let g = new F();
    let h = new F();
    let k = new F();
    const l = new F();
    const m = move(l).g();
    print(`${move(f).d()} ${move(g).e()} ${move(h).f(true)} ${move(k).f(false)} ${m.n} ${local(true)} ${local(false)}`);
    print(deeper());
}
