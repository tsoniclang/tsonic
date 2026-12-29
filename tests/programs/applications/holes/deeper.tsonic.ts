// Parts of parts, a field beside the hole, and an owner that is moved on one way.
class B {
    rows: string[];
    constructor(t: string) {
        this.rows = [t];
    }
}
type A = { b: B; n: uint32 };
function A1(t: string): A {
    return { b: new B(t), n: 1 };
}
type C = { b: B; o: B };
function C1(t: string): C {
    return { b: new B(t), o: new B(t) };
}
function size(b: owned<B>): uint32 {
    return b.rows.len();
}
function whole(a: owned<A>): uint32 {
    return a.b.rows.len();
}
class F {
    a: A;
    o: B;
    c: C;
    constructor() {
        this.a = A1("first");
        this.o = new B("other");
        this.c = C1("c");
    }
    p(this: owned<F>): uint32 {
        const n = size(move(this.a.b));
        this.a.b = new B("p");
        return n;
    }
    q(this: owned<F>): uint32 {
        const n = whole(move(this.a));
        this.a = A1("q");
        this.a.b = new B("q2");
        return n;
    }
    r(this: owned<F>): uint32 {
        const n = whole(move(this.a));
        this.o = new B("r");
        this.a = A1("r");
        return n;
    }
    s(this: owned<F>): uint32 {
        const n = size(move(this.c.b));
        this.c.b = new B("s");
        return n;
    }
    t(this: owned<F>): uint32 {
        const n = size(move(this.c.b));
        this.c.o = new B("t");
        this.c.b = new B("t");
        return n;
    }
}
function u(when: boolean): uint32 {
    let c = C1("u");
    let n: uint32 = 0;
    if (when) {
        n = v(move(c));
    } else {
        c.b = new B("u2");
        n = c.b.rows.len() + 5;
    }
    return n;
}
function v(c: owned<C>): uint32 {
    return c.b.rows.len();
}
export function deeper(): string {
    let f = new F();
    let g = new F();
    let h = new F();
    let k = new F();
    let l = new F();
    return `${move(f).p()} ${move(g).q()} ${move(h).r()} ${move(k).s()} ${move(l).t()} ${u(true)} ${u(false)}`;
}
