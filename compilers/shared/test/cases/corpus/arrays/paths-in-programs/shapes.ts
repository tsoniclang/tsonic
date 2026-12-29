class A { n:int32; constructor(){this.n=5;} }
class B { n:int32; constructor(){this.n=6;} }
function read(x:A|B):int32 { return is<A>(x) ? x.n : 10*x.n; }
function choose(flag:boolean):A|B { return flag ? new A() : new B(); }
function inspect(x:A|B|null):int32 {
    if (x === null) return -1;
    return read(x);
}
export function run(flag:boolean):int32 {
    const x=choose(flag);
    return inspect(x);
}