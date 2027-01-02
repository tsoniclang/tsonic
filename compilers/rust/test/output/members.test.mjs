import { checkReadParameters } from "../architecture/read-parameters.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { application, build, execute, runClient } from "../support/build.mjs";
import { emit } from "./source.mjs";

const source = `
interface Read { read(): int32; }
class Counter implements Read {
    value: int32;
    constructor(n: int32) { this.value = n; }
    read(): int32 { return this.value; }
    type(): int32 { return this.value; }
    into(): int32 { return this.value; }
    eq(n: int32): boolean { return this.value === n; }
    as_ref(): int32 { return this.value; }
    reset(this: mut<Counter>): void { this.add(1); }
    clone(): int32 { return this.value; }
    take(this: owned<Counter>): int32 { return this.value; }
    advance(this: owned<Counter>): int32 { this.value += 1; return this.value; }
    add(this: mut<Counter>, n: int32): void { this.value += n; }
    choose<T>(x: T): int32 { return this.value; }
    static start(): int32 { return 4; }
}
class Label {
    text: string;
    constructor(x: string) { this.text = x; }
    get(): borrow<string, this> { return this.text; }
}
function readIt(x: Read): int32 { return x.read(); }
export function main(): void {
    let c = new Counter(2);
    c.reset();
    if (c.into() !== 3) throw new Error("trait collision");
    if (!c.eq(3) || c.as_ref() !== 3) throw new Error("ordinary methods");
    c.add(Counter.start());
    if (c.read() !== 7 || readIt(c) !== 7) throw new Error("wrong receiver");
    if (c.choose<int32>(2) !== 7 || c.choose<boolean>(true) !== 7) throw new Error("wrong member");
    if (c.type() !== 7) throw new Error("keyword");
    if (c.clone() !== 7) throw new Error("clone");
    const d = new Counter(4);
    if (move(d).advance() !== 5) throw new Error("advance");
    if (move(c).take() !== 7) throw new Error("move");
    const label = new Label("ok");
    if (label.get() !== "ok") throw new Error("wrong borrow");
}`;

test("selected class methods share paths across direct and interface calls", () => {
    const { project, diagnostic } = emit(source, true);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /impl Counter \{/);
    assert.match(code, /self\.add\(1(?:i32)?\)/);
    assert.match(code, /c\.reset\(\)/);
    assert.match(code, /c\.eq\(3(?:i32)?\)/);
    assert.match(code, /c\.as_ref\(\)/);
    assert.match(code, /Counter::into\(&c\)/);
    assert.match(code, /c\.r#type\(\)/);
    assert.match(code, /label\.get\(\)/);
    assert.match(code, /fn new\(/);
    assert.match(code, /fn read\(&self\)/);
    assert.match(code, /fn add\(&mut self, /);
    assert.match(code, /fn r#type\(&self\)/);
    assert.match(code, /fn clone_2\(&self\)/);
    assert.match(code, /fn take\(self\)/);
    assert.match(code, /fn advance\(mut self\)/);
    assert.match(code, /fn get[^(]*\(&(?:'\w+ )?self\) -> &/);
    assert.equal(code.match(/fn choose<T: \?Sized>\(/g)?.length, 1);
    assert.match(code, /c\.choose\(&2i32\)/);
    assert.match(code, /c\.choose\(&true\)/);
    const folder = application(project);
    const child = execute(folder, build(folder, false), []);
    assert.equal(child.status, 0, child.stderr);
});

test("a source suffix stays reserved alongside a generic routine and a keyword keeps its spelling", () => {
    const { project, diagnostic } = emit(`
        function score<T>(x: T, n: int32): int32 { return n; }
        function score_2(): int32 { return 7; }
        function match(n: int32): int32 { return n; }
        export function run(): int32 { return match(score<int32>(0, 2) + score<boolean>(true, 3) + score_2()); }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(body.match(/pub fn score<T: \?Sized>\(/g)?.length, 1);
    assert.match(body, /score\(&0i32, 2i32\)/);
    assert.match(body, /score\(&true, 3i32\)/);
    for (const name of ["score_2", "r#match"]) {
        assert.ok(body.includes("pub fn " + name + "("), body);
        assert.equal(body.split(name + "(").length, 3, body);
        assert.ok(!body.includes("crate::main::" + name + "("), body);
    }
    assert.match(body, /fn score_2\(\) -> i32/);
});

test("generic moves preserve binder identity through forwarding and distinct closed calls", () => {
    const { project, diagnostic } = emit(`
        function pass<T>(value: owned<T>): T { return move(value); }
        function relay<T>(value: owned<T>): T { return pass<T>(move(value)); }
        function second<A, B>(x: A, y: owned<B>): origins<B, y> { return move(y); }
        export function run(): int32 {
            const x = relay<int32>(second<int32, int32>(1, 41));
            const b = relay<boolean>(second<boolean, boolean>(false, true));
            return b ? x + 1 : 0;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /fn pass<T>\(value: T\) -> T/);
    assert.match(code, /fn relay<T>\(value: T\) -> T/);
    assert.match(code, /fn second<T: \?Sized, U>\(\s*#\[allow\(unused_variables\)\]\s*x: &T,\s*y: U,\s*\) -> U/);
    assert.match(code, /pass\(value\)/);
    assert.match(code, /relay\(second\(&false, true\)\)/);
    assert.match(code, /relay\(second\(&1i32, 41i32\)\)/);
    assert.doesNotMatch(code, /T: (?:Copy|Clone)/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a source number keeps its const position through a call and an array read", () => {
    const { project, diagnostic } = emit(`
        import { comptime } from "lang:comptime";
        function width<N extends comptime<uint32>>(): uint32 { return N; }
        function via<M extends comptime<uint32>>(): uint32 { return width<M>(); }
        function first<N extends comptime<uint32>>(items: int32[N]): int32 { return items[0]; }
        export function run(): boolean {
            const two: int32[2] = [4, 8];
            const three: int32[3] = [5, 6, 7];
            return via<2>() === 2 && via<3>() === 3 && first<2>(two) === 4 && first<3>(three) === 5;
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.map(file => file.text).join("\n");
    for (const name of ["width", "via", "first"]) {
        assert.equal(body.match(new RegExp(`fn ${name}\\w*<const \\w+: usize>`, "g"))?.length, 1, name);
    }
    assert.match(body, /\[i32; [A-Z]\]/);
    runClient(project, "fn main(){assert!(library::run());}");
});

test("one generic read forwards sized values and string slices by address", () => {
    const { project, diagnostic } = emit(`
        function score<T>(x: T, n: int32): int32 { return n; }
        function call<T>(x: T, n: int32): int32 { return score<T>(x,n); }
        export function run(): int32 {
            return call<int32>(1, 20) + call<boolean>(false, 19) + call<string>("text",3);
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(body.match(/\bfn score\w*[<(]/g)?.length, 1);
    assert.equal(body.match(/\bfn call\w*[<(]/g)?.length, 1);
    assert.match(body, /pub fn score<T: \?Sized>\(\s*#\[allow\(unused_variables\)\]\s*x: &T,\s*n: i32,\s*\) -> i32/);
    assert.match(body, /pub fn call<T: \?Sized>\(x: &T,/);
    assert.match(body, /score\(x, n\)/);
    assert.match(body, /call\("text", 3i32\)/);
    assert.doesNotMatch(body, /String::from|\.to_owned\(\)|\.to_string\(\)/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a generic scalar read borrows indexed storage and the caller reads the scalar", () => {
    const { project, diagnostic } = emit(`
        function at<T>(rows:T[], i:uint32):borrow<T, rows> { return rows[i]; }
        export function run():int32 {
            const numbers:int32[]=[42];
            const flags:boolean[]=[true];
            return at<boolean>(flags,0) ? at<int32>(numbers,0) : 0;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /fn at<(?:'a, )?T>\([^)]*\) -> Result<&(?:'a )?T, Failure>/);
    assert.match(code, /\*at\(/);
    assert.equal(code.match(/fn at\w*[(<]/g)?.length, 1);
    runClient(project, "fn main(){assert_eq!(library::run().unwrap(),42);}");
});

test("an owned union argument can use the same generic push as a scalar", () => {
    const { project, diagnostic } = emit(`
        function put<T>(items:mut<T[]>,item:owned<T>):void { items.push(move(item)); }
        export function run():uint32 {
            let values:(int32|string)[]=[];
            let numbers:int32[]=[];
            put<int32|string>(values,41);
            put<int32>(numbers,1);
            return values.len()+numbers.len();
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /fn put<T>\(/);
    assert.equal(code.match(/fn put\w*[(<]/g)?.length, 1);
    runClient(project, "fn main(){assert_eq!(library::run(),2);}");
});

test("a generic parameter absent from the inputs keeps its explicit owner at a call", () => {
    const { project, diagnostic } = emit(`
        function constant<T>(n:int32):int32 {return n;}
        export function run():int32 {
            return constant<int32>(19)+constant<boolean>(23);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(code.match(/\bfn constant</g)?.length, 1);
    assert.match(code, /constant::<i32>\(19i32\)/);
    assert.match(code, /constant::<bool>\(23i32\)/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("typed indices keep domain identity without storing or copying domain values", () => {
    const { project, diagnostic } = emit(`
        import { Copy } from "lang:capabilities";
        class Id<Row> implements Copy {
            readonly position:uint32;
            constructor(position:uint32) {this.position=position;}
            same(other:Id<Row>):boolean {return this.position===other.position;}
        }
        function first(x:Id<string>):uint32 {return x.position;}
        function second(x:Id<int32>):uint32 {return x.position;}
        export function run():uint32 {
            const a=new Id<string>(40);
            const b=new Id<int32>(2);
            if(!a.same(a)||!b.same(b)){return 0;}
            return first(a)+second(b);
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(code.match(/struct Id<T>/g)?.length, 1);
    assert.match(code, /marker: (?:core::marker::)?PhantomData<fn\(\) -> T>/);
    const withTest = source => ({
        ...project,
        files: project.files.map(file =>
            file.path === "app/main.rs" ? { ...file, text: file.text + "\n" + source } : file,
        ),
    });
    const accepted = withTest(`
        struct NoTraits { _private: std::rc::Rc<()> }
        fn all<T: Copy + Clone + Eq + std::hash::Hash + std::fmt::Debug + Send + Sync>() {}
        const _: fn() = all::<Id<NoTraits>>;
        const _: () = assert!(std::mem::size_of::<Id<NoTraits>>() == std::mem::size_of::<u32>());
    `);
    runClient(accepted, "fn main(){assert_eq!(library::run(),42);}");
    const refused = withTest("struct Left; struct Right; fn wrong(x:Id<Left>) -> Id<Right> { x }");
    assert.throws(() => runClient(refused, "fn main(){}"), /mismatched types/);
});

test("two domain slots share one marker while the field named marker keeps its spelling", () => {
    const { project, diagnostic } = emit(`
        class PairKey<A, B> {
            readonly marker: uint32;
            constructor(n: uint32) { this.marker = n; }
            plus(n: uint32): uint32 { return this.marker + n; }
            get(): uint32 { return this.marker; }
        }
        export function run(): uint32 {
            const a = new PairKey<int32,string>(39);
            const b = new PairKey<string,int32>(2);
            return a.plus(1) + b.get();
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /struct PairKey<T, U>/);
    assert.match(code, /marker_2: (?:core::marker::)?PhantomData<fn\(\) -> \(T, U\)>/);
    assert.equal(code.match(/impl<T, U> PairKey<T, U>/g)?.length, 1);
    assert.doesNotMatch(code, /impl PairKey</);
    assert.match(code, /PairKey::<i32, String>::new/);
    assert.match(code, /PairKey::<String, i32>::new/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("typed indices in optional fields and lists retain their domains alongside a fixed loan", () => {
    const { project, diagnostic } = emit(`
        class Key<K> implements Copy {
            readonly position: uint32;
            constructor(n: uint32) { this.position = n; }
        }
        class History<K> {
            readonly label: borrow<string, s>;
            readonly before: Key<K> | null;
            readonly log: (Key<K> | null)[];
            constructor(s: string, k: Key<K>) {
                this.label = s;
                this.before = k;
                this.log = [k, null];
            }
            count(): uint32 { return this.log.len(); }
        }
        export function run(): uint32 {
            const label = "two";
            const x = new History<int32>(label, new Key<int32>(4));
            const y = new History<boolean>(label, new Key<boolean>(6));
            return x.count() + y.count();
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /struct History<'a, T>/);
    assert.match(code, /fn new<'a>\(s: &'a str, k: &Key<T>\) -> History<'a, T>/);
    assert.match(code, /before: Option<Key<T>>/);
    assert.match(code, /log: Vec<Option<Key<T>>>/);
    assert.doesNotMatch(code, /History<'a><T>/);
    runClient(project, "fn main(){assert_eq!(library::run(),4);}");
});

test("a repeated actual never fixes a declared slot at the impl, method or call", () => {
    const { project, diagnostic } = emit(`
        class PairKey<A,B> {
            readonly n: int32;
            constructor(n:int32) { this.n=n; }
            get<V>(same:B, other:V): int32 { return this.n; }
        }
        function count<K,V>(value:V):int32 { return 1; }
        export function run():int32 {
            const a=new PairKey<int32,int32>(20);
            const b=new PairKey<boolean,int32>(20);
            return a.get<int32>(3,4) + b.get<boolean>(5,true) +
                count<int32,int32>(6) + count<boolean,int32>(7);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    checkReadParameters(code, [["PairKey::get", 1]], { "PairKey::get": 1, "PairKey::new": 0, count: 2, run: 0 });
    assert.equal(code.match(/impl<T, U> PairKey<T, U>/g)?.length, 1);
    assert.match(
        code,
        /fn get<V: \?Sized, ReadU: \?Sized>\([^{}]*same: &ReadU,[^{}]*other: &V,[^{}]*U: std::borrow::Borrow<ReadU>/,
    );
    assert.match(code, /fn count<T, U: \?Sized>\([^{}]*value: &U/);
    assert.match(code, /count::<i32, i32>\(\s*&6i32,?\s*\)/);
    assert.match(code, /count::<bool, i32>\(&7i32\)/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("selected tagged families retain their binders through nested storage and reverse arm orders", () => {
    const { project, diagnostic } = emit(`
        class Begin<A,B> {
            readonly position:int32;
            constructor(position:int32) { this.position=position; }
        }
        class Finish<A,B> {
            readonly end:int32;
            constructor(end:int32) { this.end=end; }
        }
        class Empty {}
        type Step<A,B> = Begin<A,B> | Finish<A,B> | Empty;
        class Route<A,B> {
            readonly steps: Step<A,B>[];
            constructor() {this.steps=[];}
            count():uint32 {return this.steps.len();}
        }
        export function run():uint32 {
            const a = new Begin<int32,int32>(1);
            const b = new Finish<boolean,int32>(2);
            const c = new Finish<int32,int32>(3);
            const d = new Begin<boolean,int32>(4);
            const x = new Route<int32,int32>();
            const y = new Route<boolean,int32>();
            if(a.position + b.end + c.end + d.position !== 10){return 1;}
            return x.count() + y.count();
        }`);
    assert.equal(diagnostic, null);
    const main = project.files.find(file => file.path === "app/main.rs").text;
    const types = project.files.map(f => f.text).join("\n");
    assert.equal(main.match(/struct Route<T, U>/g)?.length, 1);
    const field = main.match(/steps: Vec<(?:[\w:]+::)?(\w+)<T, U>>/);
    assert.ok(field, main);
    const name = field[1];
    assert.equal(types.split("pub enum " + name + "<T, U>").length, 2);
    assert.match(types, /Begin\((?:[\w:]+::)?Begin<T, U>\)/);
    assert.match(types, /Finish\((?:[\w:]+::)?Finish<T, U>\)/);
    runClient(project, "fn main(){assert_eq!(library::run(),0);}");
});

test("a constrained receiver dispatches to both witnesses through one static method", () => {
    const { project, diagnostic } = emit(`
        interface Rule { score(n:int32):int32; }
        class First implements Rule { score(n:int32):int32 {return n;} }
        class Second implements Rule { score(n:int32):int32 {return n+2;} }
        function ask<R extends Rule>(r:R,n:int32):int32 {return r.score(n);}
        function forward<R extends Rule>(r:R,n:int32):int32 {return ask<R>(r,n);}
        export function run():int32 {return forward(new First(),10)+forward(new Second(),30);}
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/fn ask\w*[(<]/g)?.length, 1);
    assert.equal(code.match(/fn forward\w*[(<]/g)?.length, 1);
    assert.match(code, /trait Rule\b/);
    assert.match(code, /impl Rule for (?:[\w:]+::)?First\b/);
    assert.match(code, /impl Rule for (?:[\w:]+::)?Second\b/);
    assert.doesNotMatch(code, /dyn Rule/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("saving shared optional input reborrows a changing address", () => {
    const { project, diagnostic } = emit(`
        class Value { n:int32; constructor(n:int32) { this.n=n; } }
        function get(x: Value|null, add:int32): int32 {
            if(x===null) return add;
            return x.n+add;
        }
        function two(x:mut<Value>):int32 {
            const a=get(x,1);
            x.n+=1;
            return get(x,a);
        }
        export function run():int32 {let value = new Value(20); return two(value);}
    `);
    assert.equal(diagnostic, null);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a generic caller transmits both applied static contracts in declaration order", () => {
    const { project, diagnostic } = emit(`
        class Entry<K,V> {
            value: int32;
            constructor(n:int32) { this.value=n; }
        }
        interface Rule<K,V> { apply(this:mut<this>, item:mut<Entry<K,V>>):void; }
        interface Merge<K,V> { score(item:Entry<K,V>):int32; }
        class First implements Rule<int32,boolean>, Merge<int32,boolean> {
            apply(this:mut<First>, item:mut<Entry<int32,boolean>>):void {item.value+=1;}
            score(item:Entry<int32,boolean>):int32 {return item.value;}
        }
        class Second implements Rule<boolean,int32>, Merge<boolean,int32> {
            apply(this:mut<Second>, item:mut<Entry<boolean,int32>>):void {item.value+=2;}
            score(item:Entry<boolean,int32>):int32 {return item.value+1;}
        }
        function useBoth<K,V,R extends Rule<K,V> & Merge<K,V>>(r:mut<R>, item:mut<Entry<K,V>>):int32 {
            r.apply(item);
            return r.score(item);
        }
        function via<V,K,R extends Rule<K,V> & Merge<K,V>>(r:mut<R>, item:mut<Entry<K,V>>):int32 {
            return useBoth<K,V,R>(r,item);
        }
        export function run():int32 {
            let x=new First();
            let y=new Second();
            let a=new Entry<int32,boolean>(20);
            let b=new Entry<boolean,int32>(18);
            return via<boolean,int32,First>(x,a)+via<int32,boolean,Second>(y,b);
        }`);
    assert.equal(diagnostic, null);
    const texts = project.files.map(f => f.text).join("\n");
    assert.equal(texts.match(/fn use_both\w*[<(]/g)?.length, 1);
    assert.equal(texts.match(/fn via\w*[<(]/g)?.length, 1);
    assert.match(texts, /trait Rule<T, U>/);
    assert.match(texts, /trait Merge<T, U>/);
    assert.match(texts, /r\.apply\(/);
    assert.match(texts, /r\.score\(/);
    assert.doesNotMatch(texts, /} where |fn apply[^\n]* -> \(\)/);
    assert.match(texts, /where\s+V: Rule<U, T> \+ Merge<U, T>/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a fixed argument of a forwarded bound comes from that call's application", () => {
    const { project, diagnostic } = emit(`
        interface Rule<K> { score(n:int32):int32; }
        class Base implements Rule<boolean> { score(n:int32):int32 {return n;} }
        class First implements Rule<int32> { score(n:int32):int32 {return n+1;} }
        class Second implements Rule<int32> { score(n:int32):int32 {return n+2;} }
        function ask<K,R extends Rule<K>>(r:R,n:int32):int32 {return r.score(n);}
        function fixed<R extends Rule<int32>>(r:R,n:int32):int32 {return ask<int32,R>(r,n);}
        export function run():int32 {
            return ask<boolean,Base>(new Base(),13)+fixed<First>(new First(),13)+fixed<Second>(new Second(),13);
        }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/fn ask\w*[<(]/g)?.length, 1);
    assert.equal(text.match(/fn fixed\w*[<(]/g)?.length, 1);
    assert.match(text, /where\s+T: Rule<i32>/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("static methods keep the receiver's interior loans inside the type parameter", () => {
    const { project, diagnostic } = emit(`
        class Value {
            readonly n:int32;
            constructor(n:int32){this.n=n;}
        }
        interface Rule { bump(this:mut<this>):void; score():int32; }
        class One implements Rule {
            readonly value:borrow<Value,v>;
            count:int32;
            constructor(v:Value){this.value=v;this.count=0;}
            bump(this:mut<One>):void{this.count+=1;}
            score():int32{return this.value.n+this.count;}
        }
        class Two implements Rule {
            readonly first:borrow<Value,a>;
            readonly last:borrow<Value,b>;
            count:int32;
            constructor(a:Value,b:Value){this.first=a;this.last=b;this.count=0;}
            bump(this:mut<Two>):void{this.count+=2;}
            score():int32{return this.first.n+this.last.n+this.count;}
        }
        function score<R extends Rule>(rule:R):int32{return rule.score();}
        function evaluate<R extends Rule>(rule:mut<R>):int32{rule.bump();return score<R>(rule);}
        export function run():int32 {
            const a=new Value(12);
            const b=new Value(15);
            let x=new One(a);
            let y=new Two(a,b);
            return evaluate<One>(x)+evaluate<Two>(y);
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(f => f.text).join("\n");
    assert.equal(code.match(/fn evaluate\w*[<(]/g)?.length, 1);
    assert.match(code, /fn evaluate<T>\(rule: &mut T\)/);
    assert.match(code, /fn score<T: \?Sized>\(rule: &T\)/);
    assert.doesNotMatch(code, /dyn Rule/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a known exclusive input reborrows the caller's reference through consecutive calls", () => {
    const { project, diagnostic } = emit(`
        class Counter {
            value:int32;
            constructor(n:int32){this.value=n;}
        }
        function increment(item:mut<Counter>):void{item.value+=1;}
        function twice(item:mut<Counter>):int32{
            increment(item);
            increment(item);
            return item.value;
        }
        export function run():int32{let c=new Counter(40);return twice(c);}
    `);
    assert.equal(diagnostic, null);
    const code = project.files.find(f => f.path === "app/main.rs").text;
    assert.equal(code.match(/increment\(item\);/g)?.length, 2);
    assert.match(code, /twice\(&mut c\)/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a borrowed generic field keeps its address distinct from the argument's internal loans", () => {
    const { project, diagnostic } = emit(`
        class Amount { value:int32; constructor(n:int32){this.value=n;} }
        interface Question { ask(this:mut<this>):int32; }
        class Fixed implements Question { ask(this:mut<Fixed>):int32{return 19;} }
        class Reading implements Question {
            readonly source:borrow<Amount,a>;
            constructor(a:Amount){this.source=a;}
            ask(this:mut<Reading>):int32{return this.source.value;}
        }
        class Walk<Q extends Question> {
            readonly base:borrow<Amount,b>;
            question:mut<Q,q>;
            constructor(b:Amount,q:mut<Q>){this.base=b;this.question=q;}
            evaluate(this:mut<Walk<Q>>):int32{return this.base.value+this.question.ask();}
        }
        export function run():int32 {
            const b=new Amount(1);
            const a=new Amount(21);
            let x=new Fixed();
            let y=new Reading(a);
            let first=new Walk<Fixed>(b,x);
            let second=new Walk<Reading>(b,y);
            return first.evaluate()+second.evaluate();
        }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/struct Walk\w*\b/g)?.length, 1);
    assert.match(text, /struct Walk<'a, 'b, T>/);
    assert.match(text, /question: &'b mut T/);
    assert.match(text, /fn new<'a, 'b>\(b: &'a Amount, q: &'b mut T\) -> Walk<'a, 'b, T>/);
    assert.equal(text.match(/fn evaluate\w*[<(]/g)?.length, 1);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a tagged alias binds parameters distributed across arms with no common nominal application", () => {
    const { project, diagnostic } = emit(`
        class Left<A> { x:int32; constructor(x:int32){this.x=x;} }
        class Right<B> { y:int32; constructor(y:int32){this.y=y;} }
        type Choice<A,B> = Left<A> | Right<B>;
        class State<K,V> {
            entries:Choice<V,K>[];
            constructor(){this.entries=[];}
            count():uint32{return this.entries.len();}
        }
        export function run():uint32 {
            const x=new State<int32,boolean>();
            const y=new State<boolean,int32>();
            const z=new State<int32,int32>();
            const a=new Left<int32>(1);
            const b=new Left<boolean>(2);
            const c=new Right<int32>(3);
            const d=new Right<boolean>(4);
            if(a.x+b.x+c.y+d.y!==10) return 1;
            return x.count()+y.count()+z.count();
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(f => f.text).join("\n");
    assert.equal(code.match(/struct State\w*\b/g)?.length, 1);
    assert.equal(code.match(/enum Choice<T, U>/g)?.length, 1);
    assert.match(code, /entries: Vec<(?:[\w:]+::)?Choice<U, T>>/);
    assert.match(code, /Left\((?:[\w:]+::)?Left<T>\)/);
    assert.match(code, /Right\((?:[\w:]+::)?Right<U>\)/);
    runClient(project, "fn main(){assert_eq!(library::run(),0);}");
});

test("static witnesses share compact arguments and lift only the infallible implementation", () => {
    const { project, diagnostic } = emit(`
        import { Copy } from "lang:capabilities";
        class Key implements Copy {
            readonly value:int32;
            constructor(value:int32){this.value=value;}
        }
        interface Query { find(key:Key):int32; }
        class PlainQuery implements Query {
            find(key:Key):int32 {return key.value;}
        }
        class CheckedQuery implements Query {
            find(key:Key):int32 {
                if(key.value<0){throw new Error("missing");}
                return key.value;
            }
        }
        class AnotherPlain implements Query {
            find(key:Key):int32 {return key.value;}
        }
        class AnotherChecked implements Query {
            find(key:Key):int32 {
                if(key.value<0){throw new Error("absent");}
                return key.value;
            }
        }
        function ask<Q extends Query>(query:Q, key:Key):int32 {return query.find(key);}
        export function run():int32 {
            const a=new PlainQuery();
            const b=new CheckedQuery();
            const n=ask(a,new Key(20))+ask(b,new Key(1))
                +ask(new AnotherPlain(),new Key(20))+ask(new AnotherChecked(),new Key(1));
            try {return ask(b,new Key(-1));} catch (error) {return n;}
        }
    `);
    assert.equal(diagnostic, null);
    const types = project.files.find(file => file.path === "tsonic_types.rs").text;
    assert.match(types, /fn find\(&self, a0: Key\) -> Result<i32,/);
    runClient(project, "fn main(){assert_eq!(library::run().unwrap(),42);}");
});

test("a family propagates a witness failure only where the verified route permits it", () => {
    const { project, diagnostic } = emit(`
        interface Query { score(n:int32):int32; }
        class Plain implements Query { score(n:int32):int32 {return n;} }
        class Checked implements Query {
            score(n:int32):int32 { if(n<0) throw new Error("negative"); return n; }
        }
        function ask<Q extends Query>(q:Q, n:int32):int32 {
            if(n===123) throw new Error("stop");
            return q.score(n);
        }
        function handle<Q extends Query>(q:Q, n:int32):int32 {
            try {return q.score(n);} catch(error) {return 7;}
        }
        export function run(n:int32):int32 {
            const a=new Plain();
            const b=new Checked();
            const total=ask(a,n)+handle(a,n)+handle(b,n);
            try {return total+ask(b,n);} catch(error) {return total;}
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(body.match(/fn ask\w*[(<]/g)?.length, 1);
    assert.doesNotMatch(body, /\.score\(n\)\.expect\(/);
    runClient(
        project,
        "fn main(){assert_eq!(library::run(-1).unwrap(),5);assert_eq!(library::run(8).unwrap(),32);assert!(library::run(123).is_err());}",
    );
});

test("a shared query keeps both failing positions, their cleanup and the total caller", () => {
    const { project, diagnostic } = emit(`
        interface Query { first(n:int32):int32; second(n:int32):int32; }
        class Left implements Query {
            first(n:int32):int32 { if(n<0) throw new Error("first"); return n; }
            second(n:int32):int32 { return n; }
        }
        class Right implements Query {
            first(n:int32):int32 { return n; }
            second(n:int32):int32 { if(n<0) throw new Error("second"); return n; }
        }
        class Plain implements Query {
            first(n:int32):int32 { return n; }
            second(n:int32):int32 { return n; }
        }
        function ask<Q extends Query>(q:Q, n:int32):int32 { return q.first(n); }
        function handle<Q extends Query>(q:Q, n:int32, log:mut<int32[]>):int32 {
            let value:int32=0;
            try { value=q.first(n); } catch (error) { value=10; } finally { log.push(1); }
            try { value+=q.second(n); } catch (error) { value+=20; } finally { log.push(2); }
            return value;
        }
        export function total(n:int32):int32 { return ask(new Plain(),n); }
        export function checked(n:int32):int32 { return ask(new Left(),n); }
        export function run(n:int32):int32 {
            let log:int32[]=[];
            const a=handle(new Left(),n,log);
            const b=handle(new Right(),n,log);
            return a+b+log[0]*1000+log[1]*100+log[2]*10+log[3];
        }
    `);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(body.match(/fn handle\w*[(<]/g)?.length, 1);
    assert.equal(body.match(/fn ask\w*[(<]/g)?.length, 1);
    const total = body.match(/fn total\([^]*?\n\}/)?.[0];
    assert.ok(total);
    assert.doesNotMatch(total, /\?|Err\(|Result<|match /);
    runClient(
        project,
        "fn main(){assert_eq!(library::total(-1),-1);assert!(library::checked(-1).is_err());assert_eq!(library::run(-1).unwrap(),1240);assert_eq!(library::run(2).unwrap(),1220);}",
    );
});

test("a complete tagged result shares the borrowed generic reader with a nominal result", () => {
    const { project, diagnostic } = emit(`
        class Count {
            readonly n:int32;
            constructor(n:int32){this.n=n;}
        }
        type Choice = Count | string;
        function at<T>(rows:T[]):borrow<T,rows> { return rows[0]; }
        export function run():int32 {
            const mixed:Choice[]=[new Count(40)];
            const plain:Count[]=[new Count(2)];
            const optional:(Count|null)[]=[new Count(3)];
            const numbers:int32[]=[4];
            const first=at<Choice>(mixed);
            if (is<string>(first)) return 0;
            const second=at<Count|null>(optional);
            if (second===null) return 0;
            return first.n+at<Count>(plain).n+second.n+at<int32>(numbers);
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(body.match(/fn at\w*[(<]/g)?.length, 1);
    assert.match(body, /at\(&optional\)\?\.as_ref\(\)/);
    assert.match(body, /fn at<(?:'a, )?T>\([^)]*\) -> Result<&(?:'a )?T, Failure>/);
    runClient(project, "fn main(){assert_eq!(library::run().unwrap(),49);}");
});

test("an adjacent call stays under the short circuit in receiver, argument and field positions", () => {
    const { project, diagnostic } = emit(`
        class Count {
            readonly n:int32;
            constructor(n:int32){ this.n=n; }
            same(n:int32):boolean {return this.n===n;}
        }
        function read(n:int32):Count {
            if(n<0){throw new Error("negative");}
            return new Count(n);
        }
        function check(c:Count):boolean {return c.n===3;}
        export function run(enabled:boolean,n:int32):boolean {
            return enabled && read(n).same(3) && check(read(n)) && read(n).n!==0;
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(f => f.text).join("\n");
    assert.match(code, /&& read\(n\)\?\.same\(3i32\)/);
    assert.match(code, /&& check\(&read\(n\)\?\)/);
    assert.match(code, /&& read\(n\)\?\.n != 0/);
    runClient(
        project,
        "fn main(){ assert!(!library::run(false,-1).unwrap()); assert!(library::run(true,-1).is_err()); assert!(library::run(true,3).unwrap()); assert!(!library::run(true,4).unwrap()); }",
    );
});

test("a direct optional argument borrows its payload at the call and skips an absent save", () => {
    const { project, diagnostic } = emit(
        "class Count { readonly n:int32; constructor(n:int32){this.n=n;} }\n" +
            'function read(n:int32):Count { if(n<0) throw new Error("negative"); return new Count(n); }\n' +
            "function add(a:int32, value:Count|null):int32 { if(value===null) return a; return a+value.n; }\n" +
            "export function run(n:int32):int32 { const count=new Count(2); const a=add(1,null); const b=add(a,count); return add(b,read(n)); }",
    );
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(text, /add\(1(?:i32)?, None\)/);
    assert.match(text, /add\(a, Some\(&count\)\)/);
    assert.match(text, /add\(b, Some\(&read\(n\)\?\)\)/);
    runClient(project, "fn main(){assert_eq!(library::run(39).unwrap(),42);assert!(library::run(-1).is_err());}");
});

test("an optional scalar shadows its last subject without borrowing the scalar type as a name", () => {
    const { project, diagnostic } = emit(
        "function index(offset:uint32|null):uint32 { if(offset===null) return 0; return offset+1; }\n" +
            "export function run():uint32 { return index(41)+index(null); }",
    );
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(text, /let Some\(offset\) = &?offset else/);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a forwarded predicate retains an applied receiver with a fresh loan and both selected witnesses", () => {
    const { project, diagnostic } = emit(`
        interface Query { score(n:int32):int32; }
        class Plain implements Query { score(n:int32):int32 { return n+1; } }
        class Checked implements Query {
            score(n:int32):int32 { if(n<0) throw new Error("negative"); return n+2; }
        }
        interface Rule { apply(this:mut<this>, n:int32):int32; }
        class Wrapper<Q extends Query> implements Rule {
            q:mut<Q,q>;
            constructor(q:mut<Q>) { this.q=q; }
            apply(this:mut<Wrapper<Q>>, n:int32):int32 { return this.q.score(n); }
        }
        function applyRule<R extends Rule>(r:mut<R>, n:int32):int32 { if(n===-2) throw new Error("negative"); return r.apply(n); }
        function wrap<Q extends Query>(q:mut<Q>, n:int32):int32 {
            let w=new Wrapper<Q>(q);
            return applyRule<Wrapper<Q>>(w,n);
        }
        function forward<P extends Query>(p:mut<P>, n:int32):int32 { return wrap<P>(p,n); }
        export function run(n:int32):int32 {
            let a=new Plain();
            let b=new Checked();
            return forward(a,n)+forward(b,n);
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /impl\s*<T>\s+Rule for Wrapper<'_, T>\s+where\s+T: Query/);
    assert.equal(code.match(/Rule for Wrapper</g)?.length, 1, code);
    assert.equal(code.match(/fn (?:wrap|forward)</g)?.length, 2);
    runClient(
        project,
        "fn main(){assert_eq!(library::run(20).unwrap(),43);assert!(library::run(-1).is_err());assert!(library::run(-2).is_err());}",
    );
});

test("a successful presence test keeps the optional available to both arms", () => {
    const { project, diagnostic } = emit(`
        function add(n:int32):int32 { return n+1; }
        function choose(n:int32|null, plain:boolean):int32 {
            if(n===null) return 0;
            return plain ? n : add(n);
        }
        export function run():int32 { return choose(20,true)+choose(21,false)+choose(null,true); }
    `);
    assert.equal(diagnostic, null);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a failed later argument releases an earlier owner before handoff", () => {
    const { project, diagnostic } = emit(`
        import { drop } from "lang:classes";
        class Source {
            n:int32;
            constructor(n:int32) { this.n=n; }
            @drop end(this:mut<Source>):void {}
        }
        class Endpoint { n:int32; constructor(n:int32) { this.n=n; } }
        function get(n:int32):Endpoint { if(n<0) throw new Error("negative"); return new Endpoint(n); }
        function combine(s:owned<Source>, endpoint:Endpoint|null):int32 {
            if(endpoint===null) return 0;
            return s.n+endpoint.n;
        }
        export function run(n:int32):int32 { return combine(new Source(22),get(n)); }
    `);
    assert.equal(diagnostic, null);
    runClient(project, "fn main(){assert_eq!(library::run(20).unwrap(),42); assert!(library::run(-1).is_err());}");
});

test("a cursor borrows one generic owner with the original arguments and outer address", () => {
    const { project, diagnostic } = emit(`
class Shelf<K, V> {
    key: origins<K, key>;
    value: origins<V, value>;
    position: int32;
    constructor(key: owned<K>, value: owned<V>, position: int32) {
        this.key = move(key);
        this.value = move(value);
        this.position = position;
    }
}
class Cursor<A, B> {
    readonly source: borrow<Shelf<B, A>, source>;
    constructor(source: Shelf<B, A>) { this.source = source; }
    read(): int32 { return this.source.position; }
}
class Edit<A, B> {
    source: mut<Shelf<B, A>, source>;
    constructor(source: mut<Shelf<B, A>>) { this.source = source; }
    set(this: mut<this>, n: int32): void { this.source.position = n; }
}
function update(a: mut<Shelf<string, uint32>>, b: mut<Shelf<uint32, string>>): void {
    let first = new Edit<uint32, string>(a);
    let second = new Edit<string, uint32>(b);
    first.set(19);
    second.set(23);
}
export function run(): int32 {
    let a = new Shelf<string, uint32>("left", 2, 0);
    let b = new Shelf<uint32, string>(7, "right", 0);
    update(a, b);
    const first = new Cursor<uint32, string>(a);
    const second = new Cursor<string, uint32>(b);
    return first.read() + second.read();
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.find(file => file.path === "app/main.rs").text;
    for (const name of ["Cursor", "Edit", "Shelf"]) {
        assert.equal(text.match(new RegExp("\\bstruct " + name + "\\w*\\b", "g"))?.length, 1, text);
    }
    assert.match(text, /struct Cursor<'a, T, U> [^{]*\{[^}]*source: &'a Shelf<U, T>/, text);
    assert.match(text, /struct Edit<'a, T, U> [^{]*\{[^}]*source: &'a mut Shelf<U, T>/, text);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});

test("a lent field stays borrowed in an optional result and copies only at a closed scalar call", () => {
    const { project, diagnostic } = emit(`
class Holder<K> {
    key: origins<K, key>;
    constructor(key: owned<K>) { this.key = move(key); }
}
class Keys<K> {
    readonly source: borrow<Holder<K>, source>;
    constructor(source: Holder<K>) { this.source = source; }
    read(ok: boolean): borrow<K | null, source> {
        if (!ok) return null;
        return this.source.key;
    }
    direct(): borrow<K, source> { return this.source.key; }
}
export function go(): int32 {
    const first = new Holder<int32>(42);
    const other = new Holder<boolean>(true);
    const a = new Keys<int32>(first);
    const b = new Keys<boolean>(other);
    const r = a.read(b.direct());
    return r !== null && (b.read(true) ?? false) && b.read(false) === null ? a.direct() : 0;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    const methods = code.match(/impl<'a, T> Keys<'a, T> \{([\s\S]*?)\n\}/)?.[1];
    assert.ok(methods, code);
    assert.match(methods, /fn read\(&self, ok: bool\) -> Option<&'a T>/, code);
    assert.match(code, /\(a\.read\(ok\)\)\.copied\(\)/, code);
    assert.match(methods, /fn direct\(&self\) -> &'a T/, code);
    runClient(project, "fn main(){assert_eq!(library::go(),42);}");
});

test("only a consuming trait on this receiver needs qualification", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";
function* values(): Sequence<int32> {try { yield 1; } finally { throw new Error("end"); }}
class Sample {
  n: int32; pending: Sequence<int32>;
  constructor(n: int32) { this.n=n; this.pending=values(); }
  tryRelease(): int32 { return this.n; }
}
export function result():int32 { const item=new Sample(42); return item.tryRelease(); }
        class Plain {
            tryRelease(): int32 { return 4; }
            into(this: owned<Plain>): int32 { return 5; }
        }
        export function plain(): int32 {
            const p = new Plain();
            const n = p.tryRelease();
            return n + move(p).into();
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /Sample::try_release\(&item\)/);
    assert.equal(code.match(/TryRelease::try_release\(item\)/g)?.length, 1);
    assert.match(code, /p\.try_release\(\)/);
    assert.match(code, /p\.into\(\)/);
    runClient(project, "fn main() { assert_eq!(library::result().unwrap(), 42); assert_eq!(library::plain(), 9); }");
});

test("an author's isSome is not evidence for a presence pattern", () => {
    const { project, diagnostic } = emit(`
        class Check {
            n: int32;
            constructor(n: int32) { this.n = n; }
            isSome(): boolean { return this.n < 0; }
        }
        function choose(c: Check, n: int32 | null): int32 {
            if (c.isSome()) { return 9; }
            if (n === null) { return 3; }
            return n;
        }
        export function total(): int32 {
            const yes = new Check(-1);
            const no = new Check(0);
            return choose(yes, 1) + choose(no, null) + choose(no, 5);
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /c\.is_some\(\)/);
    runClient(project, "fn main() { assert_eq!(library::total(), 17); }");
});

test("a projected optional read retains the temporary through the selected arm", () => {
    const { project, diagnostic } = emit(`
        class Label {
            readonly text: string | null;
            constructor(text: owned<string | null>) { this.text = move(text); }
        }
        function label(some: boolean): Label {
            if (some) return new Label("value");
            return new Label(null);
        }
        function inspect(text: string): boolean { return text === "value"; }
        export function run(some: boolean): boolean { return inspect(label(some).text ?? ""); }
    `);
    assert.equal(diagnostic, null);
    runClient(project, "fn main() { assert!(library::run(true)); assert!(!library::run(false)); }");
});

test("a type-selected numeric function leaves both callers generic and copies only concrete scalar reads", () => {
    const { project, diagnostic } = emit(`
        import { base } from "lang:comptime";
        type Key = base<int32 | uint32>;
        function order(a: int32, b: int32): boolean { return a < b; }
        function order(a: uint32, b: uint32): boolean { return a > b; }
        function compare<K extends Key>(a: K, b: K): boolean { return order(base(a), base(b)); }
        function testPair<K extends Key>(a: K, b: K): boolean { return compare(a, b); }
        function via<K extends Key>(a: K, b: K): boolean { return testPair(a, b); }
        export function run(): boolean {
            return via<int32>(1, 2) && via<uint32>(2, 1) && !compare<int32>(2, 1);
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/fn test_pair\w*[<(]/g)?.length, 1);
    assert.equal(text.match(/fn via\w*[<(]/g)?.length, 1);
    assert.match(text, /trait CompareOperation\b/);
    assert.match(text, /impl CompareOperation for i32\b/);
    assert.match(text, /impl CompareOperation for u32\b/);
    runClient(project, "fn main(){assert!(library::run());}");
});

test("a caller retains the type selecting its method's callback", () => {
    const { project, diagnostic } = emit(`
        function apply(f: () => int32): int32 { return f(); }
        class Source<T> {
            n: int32;
            constructor(n: int32) { this.n = n; }
            read(): int32 { return this.inner(); }
            private inner(): int32 {
                const number = this.n;
                return apply(() => number);
            }
        }
        export function run(): int32 {
            return new Source<int32>(16).read() + new Source<boolean>(26).read();
        }`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/struct Source(?:_\d+)?</g)?.length, 1);
    assert.equal(text.match(/\bstruct Captures\d+\b/g)?.length, 1);
    runClient(project, "fn main(){assert_eq!(library::run(),42);}");
});
