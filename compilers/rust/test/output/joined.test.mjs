import assert from "node:assert/strict";
import test from "node:test";
import { emit, emitText, checkClient } from "./source.mjs";

test("join keeps exactly one text claim per stored element", () => {
    for (const [item, extra, claims] of [
        ["s", "", 1],
        ["s.clone()", "", 1],
        ["s", "parts.push(s);", 2],
    ]) {
        const { project, diagnostic } = emitText(`import { join as together } from "common:text";
export function join(s: string): string {
    let parts: string[] = [];
    parts.push(${item});
    ${extra}
    return parts.together(",");
}`);
        assert.equal(diagnostic, null);
        const code = project.files.map(f => f.text).find(text => text.includes("fn join(s:"));
        assert.equal(code.match(/(?:Clone::clone|\.(?:clone|to_owned)\(\))/g)?.length, claims);
        checkClient(
            project,
            `let name = String::from("aλ");
        let result = library::join(&name);
        drop(name);
        assert_eq!(result.as_str(), "${extra ? "aλ,aλ" : "aλ"}");`,
        );
    }
});

const discard = `
class Box { @drop release(this: mut<Box>): void {} }
function identity<T>(x: owned<T>): T { return move(x); }
function consume<T>(x: owned<T>): void { identity<T>(move(x)); }
`;
const ordinary = `export function read(): void { consume<Box>(new Box()); consume<int32>(1); }`;
const transfer = `export function idle(x: owned<Task<int32>>): void { consume<Task<int32>>(move(x)); }`;

function checked(source) {
    const { project, diagnostic } = emit(discard + source);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/fn consume</g)?.length, 1);
    return { project, text };
}

test("an ordinary discarded result ends without demanding a driver in either application order", () => {
    for (const body of ["consume<Box>(new Box()); consume<int32>(1);", "consume<int32>(1); consume<Box>(new Box());"]) {
        const { project, text } = checked(`export function read(): void { ${body} }`);
        assert.doesNotMatch(text, /\bdetach\(|fn consume<[^\n]*executor/);
        checkClient(project, "library::read();");
    }
});

const runTask = `
    use tsonic_runtime::{Owned, TryRelease, task::{started, Delivery::Delivered}};
    let task = started(async { Delivered(42i32) }, |_| Ok(()))?;
    library::idle(Owned::new(task, TryRelease::try_release), &library::case_driver::Executor);
    library::read();
`;

test("one open handoff selects either detach or ordinary release, including through a caller", () => {
    for (const source of [
        transfer + ordinary,
        ordinary + transfer,
        `
        function relay<T>(x:owned<T>):void { consume<T>(move(x)); }
        export function idle(x:owned<Task<int32>>):void { relay<Task<int32>>(move(x)); }
        export function read():void { relay<Box>(new Box()); }
    `,
    ]) {
        const { project, text } = checked(source);
        assert.match(text, /type Context<'ctx> = \(\);/);
        assert.match(text, /type Context<'ctx> = &'ctx (?:[\w:]+::)?Executor;/);
        assert.equal(text.match(/fn consume<T\b/g)?.length, 1);
        checkClient(project, runTask);
    }
});

test("the failure of an ordinary end returns to the caller at the discarded call", () => {
    const { project } = checked(
        transfer +
            `
        export function* pending():Sequence<int32> { try { yield 1; } finally { throw new Error("close"); } }
        export function read(input:owned<Sequence<int32>>):string {
            try { consume<Sequence<int32>>(move(input)); }
            catch(e) { return e.message; }
            return "missed";
        }
    `,
    );
    checkClient(
        project,
        `
        use tsonic_runtime::{Owned, TryRelease, sequence::Advance};
        let Advance::Item(rest, 1) = library::pending().transfer().next() else { panic!() };
        let result = library::read(Owned::new(rest,TryRelease::try_release));
        assert_eq!(result.as_str(),"close");
    `,
    );
});

test("two ordinary Cell.set applications dispose the displaced value without a task launch", () => {
    const { project, diagnostic } = emit(`
        import { Cell } from "common:cell";
        import { Map } from "common:collections";
        export function run(): void {
            const a = new Cell<int32>(1);
            a.set(2);
            const b = new Cell<Map<string,string>>(new Map<string,string>());
            b.set(new Map<string,string>());
        }
    `);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.doesNotMatch(text, /detach\(result,/);
    checkClient(project, "library::run();");
});

test("an identity of an applied type uses its declared arguments through a caller", () => {
    const { project, diagnostic } = emit(`
        import { typeid } from "lang:ast";
        class Pair<A,B> {
            first:origins<A,first>; second:origins<B,second>;
            constructor(first:owned<A>,second:owned<B>) { this.first=move(first); this.second=move(second); }
        }
        function key<A,B>():uint32 { return typeid<Pair<A,B>>(); }
        function reverse<A,B>():uint32 { return key<B,A>(); }
        function nested<A,B>():uint32 { return key<B,Pair<B,A>>(); }
        export function run():boolean {
            const first = new Pair<int32,string>(1,"a");
            const second = new Pair<string,int32>("b",2);
            const a = new Pair<int32,Pair<int32,string>>(3,move(first));
            const b = new Pair<string,Pair<string,int32>>("c",move(second));
            return nested<string,int32>() === typeid<Pair<int32,Pair<int32,string>>>() &&
                nested<int32,string>() === typeid<Pair<string,Pair<string,int32>>>() &&
                reverse<string,int32>() === typeid<Pair<int32,string>>() &&
                reverse<int32,string>() === typeid<Pair<string,int32>>() &&
                key<int32,string>() !== key<string,int32>();
        }
    `);
    assert.equal(diagnostic, null);
    checkClient(project, "assert!(library::run());");
});

test("two independent disposal contexts can transfer either value", () => {
    const { project } = checked(`
        function both<A,B>(a:owned<A>,b:owned<B>):void {
            identity<A>(move(a));
            identity<B>(move(b));
        }
        export function left(x:owned<Task<int32>>):void { both<Task<int32>,Box>(move(x),new Box()); }
        export function right(x:owned<Task<int32>>):void { both<Box,Task<int32>>(new Box(),move(x)); }
        export function read():void { both<Box,int32>(new Box(),1); consume<int32>(2); }
    `);
    checkClient(
        project,
        `
        use tsonic_runtime::{Owned, TryRelease, task::{started, Delivery::Delivered}};
        for apply in [library::left, library::right] {
            let task = started(async { Delivered(42i32) }, |_| Ok(()))?;
            apply(Owned::new(task, TryRelease::try_release), &library::case_driver::Executor);
        }
        library::read();
    `,
    );
});

test("a tagged family tests a fixed arm in the same storage in both applications", () => {
    const { project, diagnostic } = emit(`
        class Begin<A,B> { readonly position:int32; constructor(n:int32) {this.position=n;} }
        class Finish<A,B> { readonly end:int32; constructor(n:int32) {this.end=n;} }
        class Empty { readonly flag:boolean; constructor(flag:boolean) {this.flag=flag;} }
        type Step<A,B> = Begin<A,B> | Finish<A,B> | Empty;
        function empty<A,B>(step:Step<A,B>):boolean {
            if(is<Begin<A,B>>(step)) {return step.position === 1;}
            if(!is<Empty>(step)) {return false;}
            return step.flag;
        }
        function make<A,B>(n:int32):Step<A,B> {
            const step:Step<A,B> = new Begin<A,B>(n);
            if(!empty<A,B>(step)) { return new Finish<A,B>(n); }
            return move(step);
        }
        function finish<A,B>(step:owned<Step<A,B>>):boolean {
            if(!is<Finish<A,B>>(step)) {return false;}
            return step.end === 2;
        }
        export function run():boolean {
            const first:Step<int32,string> = new Empty(true);
            const second = make<string,int32>(2);
            const third = make<int32,string>(1);
            return empty<int32,string>(first) && !empty<string,int32>(second) && empty<int32,string>(third)
              && !finish<int32,string>(move(first)) && finish<string,int32>(move(second));
        }
    `);
    assert.equal(diagnostic, null);
    checkClient(project, "assert!(library::run());");
});

test("the same forwarded operation on distinct types uses the supplier of each call", () => {
    const { project, text } = checked(`
        function both<A,B>(a:owned<A>,b:owned<B>):void {
            consume<A>(move(a));
            consume<B>(move(b));
        }
        function swap<A,B>(a:owned<A>,b:owned<B>):void {
            both<B,A>(move(b),move(a));
        }
        export function left(x:owned<Task<int32>>):void { swap<Task<int32>,Box>(move(x),new Box()); }
        export function right(x:owned<Task<int32>>):void { swap<Box,Task<int32>>(new Box(),move(x)); }
        export function read():void { swap<Box,int32>(new Box(),1); }
    `);
    assert.equal(text.match(/fn both</g)?.length, 1);
    assert.equal(text.match(/fn swap</g)?.length, 1);
    checkClient(
        project,
        `
        use tsonic_runtime::{Owned, TryRelease, task::{started, Delivery::Delivered}};
        for apply in [library::left, library::right] {
            let task = started(async { Delivered(42i32) }, |_| Ok(()))?;
            apply(Owned::new(task, TryRelease::try_release), &library::case_driver::Executor);
        }
        library::read();
    `,
    );
});

test("a fixed task reason keeps an executor while another disposal varies", () => {
    const { project, text } = checked(`
        function fixed<T>(x:owned<T>, t:owned<Task<int32>>):void {
            consume<T>(move(x));
            consume<Task<int32>>(move(t));
        }
        export function idle(x:owned<Task<int32>>):void { fixed<Box>(new Box(),move(x)); }
        export function two(x:owned<Task<int32>>,t:owned<Task<int32>>):void { fixed<Task<int32>>(move(x),move(t)); }
        export function read():void { consume<Box>(new Box()); }
    `);
    assert.equal(text.match(/fn fixed</g)?.length, 1);
    checkClient(
        project,
        runTask +
            `
        let one = started(async { Delivered(3i32) }, |_| Ok(()))?;
        let two = started(async { Delivered(4i32) }, |_| Ok(()))?;
        library::two(Owned::new(one, TryRelease::try_release),Owned::new(two, TryRelease::try_release), &library::case_driver::Executor);
    `,
    );
});

test("a fixed interface application binds the generic implementer once", () => {
    const { project, diagnostic } = emit(`
        interface Score { score():int32; }
        interface Rule<K>{ run(key:K):int32; }
        class One implements Score { score():int32 { return 1; } }
        class Two implements Score { score():int32 { return 2; } }
        class Runner<S extends Score> implements Rule<int32> {
            value:origins<S,value>;
            constructor(value:owned<S>){ this.value=move(value); }
            run(key:int32):int32 { return this.value.score()+key; }
        }
        function via<K,R extends Rule<K>>(rule:R,key:K):int32 {return rule.run(key);}
        function call<S extends Score>(value:owned<S>):int32 {
            const rule=new Runner<S>(move(value));
            return via<int32,Runner<S>>(rule,7);
        }
        export function run():int32 { return call(new One())+call(new Two()); }
    `);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/impl\s*<[^>]+> Rule<i32> for Runner<[^>]+>/g)?.length, 1);
    checkClient(project, "assert_eq!(library::run(),17);");
});

test("a generic class with an instance constraint reads the nominal receiver directly", () => {
    const { project, diagnostic } = emit(`
        interface Score { score():int32; }
        class One implements Score { score():int32 {return 1;} }
        class Two implements Score { score():int32 {return 2;} }
        class Reader<S extends Score> {
            read(value:S):int32 {return value.score();}
        }
        function read<S extends Score>(value:S):int32 {return new Reader<S>().read(value);}
        export function run():int32 {return read(new One())+read(new Two());}
    `);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.doesNotMatch(text, /\bReadT\b/);
    checkClient(project, "assert_eq!(library::run(),3);");
});

test("a borrowed optional argument and a whole borrowed result preserve their distinct loans", () => {
    const { project, diagnostic } = emit(`
        class Key<T> implements Copy {
            readonly n:int32;
            constructor(n:int32){this.n=n;}
        }
        function first<T>(xs:T[]):borrow<T,xs>{return xs[0];}
        function read<T>(key:Key<T>|null):int32 { return key === null ? 0 : key.n; }
        function via<T>(key:Key<T>):int32 {
            const xs:(Key<T>|null)[]=[key];
            const value:Key<T>|null = first<Key<T>|null>(xs);
            return read<T>(value)+read<T>(key);
        }
        export function run():int32 {return via(new Key<int32>(2))+via(new Key<string>(5));}
    `);
    assert.equal(diagnostic, null);
    checkClient(project, "assert_eq!(library::run()?,14);");
});

test("a static caller takes only the context of the selected member in either order", () => {
    const plain = `export function plain():int32 {return newPackage(new Local());}`;
    const driven = `export function driven():int32 {return newPackage(new Active());}`;
    for (const exports of [plain + driven, driven + plain]) {
        const { project, diagnostic } = emit(
            `
            interface Target {name():int32; build():int32;}
            async function work():Task<int32>{return 3;}
            class Local implements Target {
                name():int32{return 11;}
                build():int32{work();return 1;}
            }
            class Active implements Target {
                name():int32{work();return 9;}
                build():int32{return 2;}
            }
            function newPackage<T extends Target>(target:T):int32{return target.name();}
            function make<T extends Target>(target:T):int32{return target.build();}
            export function localBuild():int32{return make(new Local());}
            export function activeBuild():int32{return make(new Active());}
        ` + exports,
        );
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.equal(text.match(/fn new_package</g)?.length, 1);
        assert.match(text, /type Context\d+<'ctx> = \(\)/);
        assert.match(text, /type Context\d+<'ctx> = &'ctx /);
        checkClient(
            project,
            `
            assert_eq!(library::plain(),11);
            assert_eq!(library::active_build(),2);
            let executor=&library::case_driver::Executor;
            assert_eq!(library::driven(executor),9);
            assert_eq!(library::local_build(executor),1);
        `,
        );
    }
});
