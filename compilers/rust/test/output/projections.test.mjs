import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit } from "./source.mjs";

function example(source) {
    const { project, diagnostic } = emit(source);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    return { project, body };
}

test("an immediate field read uses the checked reference and assignments keep a mutable place", () => {
    const { body, project } = example(`
        type RecordRow = { n:int32, text:string };
        function take(x:string):string {return x;}
        function read(rows:RecordRow[],i:uint32):string {return take(rows[i].text);}
        function change(rows:mut<RecordRow[]>,i:uint32):int32 {
            rows[i].n=7;
            return rows[i].n;
        }
        export function run(i:uint32):int32 {
            let rows:RecordRow[]=[{n:3,text:"ok"}];
            if(read(rows,i)!=="ok"){return 0;}
            return change(rows,i);
        }
    `);
    assert.match(body, /at\(rows, i\)\?\.text/);
    assert.match(body, /at\(rows, i\)\?\.n/);
    assert.match(body, /check\([^;]+\)\?;[\s\S]*?\[i as usize\]\.n = 7i32/);
    checkClient(project, "assert_eq!(library::run(0)?,7);assert!(library::run(1).is_err());");
});

test("a conditional binds its tested payload once and keeps the other expression lazy", () => {
    const { body, project } = example(`
        type Point={x:int32,y:int32};
        type Missing={n:int32};
        function fail():int32 {throw new Error("missing");}
        function total(a:Point|null):int32 {return a===null ? 0 : a.x+a.y;}
        function score(a:Point|Missing):int32 {return is<Point>(a) ? a.x+a.y : fail();}
        export function run(present:boolean):int32 {
            const point:Point={x:9,y:12};
            const absent:Missing={n:0};
            if(!present){return score(absent);}
            return total(null)+total(point)+score(point);
        }
    `);
    assert.match(body, /match &?a \{\s*Some\((\w+)\) => \1\.x \+ \1\.y,/);
    assert.match(body, /::Point\(point\) => point\.x \+ point\.y,/);
    assert.doesNotMatch(body, /unreachable!|matches!|\.unwrap\(/);
    checkClient(project, "assert_eq!(library::run(true)?,42);assert!(library::run(false).is_err());");
});

test("a two-member decision borrows each selected payload once in statements and expressions", () => {
    const { body, project } = example(`
        type First={a:int32};
        type Second={b:int32};
        function select(x:First|Second):int32 {
            if(is<First>(x)){return x.a+x.a;}else{return x.b+x.b;}
        }
        function choose(x:First|Second):int32 {return !is<First>(x)?x.b+x.b:x.a+x.a;}
        export function run(left:boolean):int32 {
            const first:First={a:5};
            const second:Second={b:7};
            if(left){return select(first)+choose(first);}
            return select(second)+choose(second);
        }
    `);
    assert.equal(body.match(/match &?x \{/g)?.length, 2);
    assert.equal(body.match(/::First\((\w+)\) => (?:\{\s*return )?\1\.a \+ \1\.a/g)?.length, 2);
    assert.equal(body.match(/::Second\((\w+)\) => (?:\{\s*return )?\1\.b \+ \1\.b/g)?.length, 2);
    assert.doesNotMatch(body, /unreachable!|matches!|_ =>/);
    checkClient(project, "assert_eq!(library::run(true),20);assert_eq!(library::run(false),28);");
});
