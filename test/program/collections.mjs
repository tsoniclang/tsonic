import assert from "node:assert/strict";
import { test } from "node:test";

const collections = 'import { FixedArray, Fin } from "tsonic/collections";';
const pair = "function pair(a:mut<int32>, b:mut<int32>):void{a=b;}";
const row = "let r=new FixedArray<int32, 2>(2,3);";
const maybe = "export function f(x:int32|null, y:int32|null):int32{";

export function checkCollections(check, accepted) {
    const run = text => check({ "entry.ts": text });
    const ok = text => accepted(run(text));
    const diagnostics = text => run(text).diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]);
    const codes = text => diagnostics(text).map(([code]) => code);
    const inArray = body => collections + pair + "export function f(i:uint32):void{" + body + "}";

    test("collection constructors and factories use their own literal domains and reject bare heads", () => {
        const use = expression => collections + "export function f():void{" + expression + ";}";
        for (const expression of ["new FixedArray<uint32,1>(-1)", "Fin.from<2>(-1)"]) {
            assert.deepEqual(diagnostics(use(expression)), [["NUM01", "-1"]]);
        }
        assert.deepEqual(diagnostics(use("new Fin<4>(2)")), [["CALL05", "Fin"]]);
        assert.deepEqual(diagnostics(use("Fin<4>(2)")), [["BODY05", "Fin"], ["SIG03", "<4>"]]);
        assert.deepEqual(diagnostics(use("FixedArray<uint32,1>(1)")), [["BODY05", "FixedArray"], ["SIG03", "<uint32,1>"]]);
        assert.deepEqual(diagnostics(use("const name=Fin")), [["BODY05", "Fin"]]);
    });

    test("a choice diagnostic keeps the grouping on each original operand", () => {
        for (const value of ["(x??y)??(true)", "true?(x??y):(true)"]) {
            const text = maybe + "return " + value + ";}";
            const span = site => text.slice(site.start, site.end);
            assert.deepEqual(run(text).diagnostics.map(d => [d.code, span(d.site), d.related.map(span)]),
                [["BODY03", "(true)", ["(x??y)"]]]);
        }
    });

    test("null and undefined tests narrow either way, across short circuits and continuing paths", () => {
        for (const body of [
            "if(x===null)return 0;return x;",
            "if(null!==x && x>0)return x;return 0;",
            "if(undefined===x || x<0)return 0;return x;",
            "return x===null ? y??2 : x;",
            "return x??y??4;",
            "if(!(x===null))return x;return 0;",
        ]) ok(maybe + body + "}");
    });

    test("a mutable parameter can change an exact arm but cannot replace a narrower owner", () => {
        const change = "function change(n:mut<int32>):void{n=7;}";
        const replace = "function replace(n:mut<int32|null>):void{n=null;}";
        const prefix = change + replace + "export function f(flag:boolean):int32{";
        ok(prefix + "let n:int32|null=flag?3:null;if(n===null)return 0;change(n);return n;}");
        assert.deepEqual(codes(prefix + "let n=2;replace(n);return n;}"), ["ACCESS02"]);
        assert.deepEqual(codes(prefix + "let n:int32|null=3;if(n===null)return 0;replace(n);return n;}"), ["BODY02"]);
    });

    test("loop exits carry their own possible arms and a back edge can weaken a known arm", () => {
        const prefix = "export function f(ok:boolean):int32{let n:int32|null=2;if(n===null)return 0;";
        ok(prefix + "while(true){if(n!==null)break;n=2;}return n;}");
        ok(prefix + "while(n!==null){n=null;continue;}return n??9;}");
        assert.deepEqual(codes(prefix + "while(ok){let m:int32=n;n=null;}return 0;}"), ["BODY02"]);
        assert.deepEqual(codes(prefix + "while(ok){n=null;break;}return n;}"), ["BODY02"]);
    });

    test("a union retains hidden loans at both the test and the use of the payload", () => {
        const text = "class V{a:borrow<int32,a>;b:borrow<int32,b>;constructor(a:int32,b:int32){this.a=a;this.b=b;}}" +
            "function see(n:int32):void{} export function f():void{let a=1;let v:V|null=null;" +
            "v=new V(a,a);a=2;if(v!==null)see(v.a);}";
        assert.deepEqual(diagnostics(text), [["LOAN02", "v"], ["LOAN02", "v.a"]]);
    });

    test("array extents, element modes and proved indices have distinct diagnostics", () => {
        ok(inArray("let empty=new FixedArray<int32,0>();let flags=new FixedArray<boolean,2>();"));
        ok(inArray(row + "pair(r[0],r[1]);"));
        ok(inArray(row + "const k=Fin.from<2>(i);if(k!==null)r[k]=3;"));
        for (const [body, code] of [
            ["let a=new FixedArray<int32,2>(4);", "CALL02"],
            ["let a=new FixedArray<string,2>();", "CALL02"],
            ["let a=new FixedArray<int32,2>(4,true);", "CALL03"],
            ["let a=new FixedArray<int32,0>();a[0];", "INDEX01"],
            [row + "const k:uint32=2;r[k];", "INDEX01"],
            [row + "let k=1;r[k];", "INDEX02"],
            [row + "const k=Fin.from<3>(i);if(k!==null)r[k];", "INDEX02"],
            [row + "pair(r[0],r[0]);", "ACCESS03"],
            [row + "pair(r[0],r[i]);", "ACCESS03"],
            [row + "move(r[0]);", "MOVE01"],
        ]) assert.deepEqual(codes(inArray(body)), [code], body);
    });

    test("an unknown subscript invalidates all overlapping facts but a distinct element keeps its fact", () => {
        const prefix = collections + "export function f(i:uint32):int32{let a=new FixedArray<int32|null,2>(1,2);" +
            "if(a[0]===null)return 0;";
        ok(prefix + "a[1]=null;return a[0];}");
        assert.deepEqual(codes(prefix + "a[i]=null;return a[0];}"), ["BODY02"]);
        assert.deepEqual(codes(prefix + "if(a[i]===null)return 0;return a[i];}"), ["BODY02"]);
    });

    test("a projected coalescing choice retains the selected member only", () => {
        const prefix = "class P{a:int32;b:int32;constructor(){this.a=1;this.b=2;}}" +
            "function take(n:int32,m:mut<int32>):void{} export function f(x:owned<P|null>,y:owned<P>):void{";
        const both = "take((x??y).a,y.a);}";
        assert.deepEqual(codes(prefix + both), ["ACCESS03"]);
        assert.deepEqual(codes(prefix + "if(x===null)" + both), ["ACCESS03"]);
        ok(prefix + "if(x!==null)" + both);
        ok(prefix + "take((x??y).a,y.b);}");
    });

    test("a read loan of the original union can come from either arm", () => {
        const prefix = "function use(a:int32|null,b:mut<int32|null>):void{}" +
            "export function f():void{let x:int32|null=1;let y:int32|null=2;let z:int32|null=3;";
        for (const place of ["x", "y"]) {
            assert.deepEqual(codes(prefix + "use(x??y," + place + ");}"), ["ACCESS03"]);
        }
        ok(prefix + "use(x??y,z);}");
    });

    test("an index holds its array and a write holds only the enclosing place", () => {
        const matrix = collections + "type Row=FixedArray<int32,2>;" +
            "function edit(r:mut<Row>):uint32{r[0]=2;return 1;}" +
            "export function f(a:mut<FixedArray<Row,2>>):int32{";
        ok(matrix + "return a[0][edit(a[1])];}");
        assert.deepEqual(codes(matrix + "return a[0][edit(a[0])];}"), ["ACCESS03"]);
        const point = "class P{x:int32;y:int32;constructor(){this.x=1;this.y=2;}}" +
            "function change(n:mut<int32>):int32{n=3;return 4;}" +
            "function reset(p:mut<P>):int32{p=new P();return 5;}" +
            "export function f(p:mut<P>):void{";
        ok(point + "p.x=change(p.y);p.x=change(p.x);}");
        const text = point + "p.x=reset(p);}";
        const span = site => text.slice(site.start, site.end);
        assert.deepEqual(run(text).diagnostics.map(d => [d.code, span(d.site), d.related.map(span)]),
            [["ACCESS03", "p", ["p.x"]]]);
    });

    test("a member needs one possible receiver and a test refines only stable storage", () => {
        const prefix = "class A{n:int32;constructor(){this.n=1;}}class B{n:int32;constructor(){this.n=2;}}" +
            "export function f(x:A|B|null):int32{";
        assert.deepEqual(codes(prefix + "if(x===null)return 0;return x.n;}"), ["FIELD04"]);
        ok(prefix + "if(is<A>(x))return x.n;if(x===null)return 0;return x.n;}");
        ok(prefix + "if(is<A|B>(x))return is<A>(x)?x.n:x.n;return 0;}");
        ok(prefix + "if(is<int32>(x))return 0;return 1;}");
        const changing = "function g():int32|null{return null;}export function f():int32{";
        assert.deepEqual(codes(changing + "if(g()===null)return 0;return g();}"), ["BODY02"]);
    });

    test("coalescing a long chain is iterative and void cannot be tested for absence", () => {
        ok(maybe + "return " + "x??".repeat(1200) + "0;}");
        ok("function use(i:int32):void{}" + maybe + "use(" + "x??".repeat(1200) + "0);return 1;}");
        for (const source of ["g()??1", "null??g()", "g()===null"]) {
            assert.deepEqual(codes("function g():void{}export function f():void{" + source + ";}"), ["BODY03"]);
        }
    });
}
