import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

const group = `
attr(native({category:"owner", release:"platform"}), {
    spawn:[native({thread:"any", requires:"nothing", receiver:{escapes:"no"}}), {job:native({region:"receiver"})}]
});
declare class Group {spawn(job:owned<()=>void>):void;}
attr(native({thread:"any", requires:"nothing"}), {body:native({region:"fresh"})});
declare function scope(body:(s:Group)=>void):void;
`;

function check(text, refusal = null) {
    const project = api.createProject(false);
    api.limitSource(project, 32, 100000, 10000, 30);
    api.limitAnalysis(project, 128, 10000000, 1000);
    api.limitEvaluation(project, 1000000, 128, 8000000);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 12);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 12);
    api.addModule(project, "app", "main.ts", Buffer.from(group + text));
    api.addRoot(project, "app", "main.ts");
    const result = api.checkSource(project);
    const codes = result.diagnostics.map(row => row.code);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    if (refusal === null) {
        assert.deepEqual(codes, []);
        assert.ok(result.assembly?.program);
    } else {
        assert.ok(codes.includes(refusal), `Expected ${refusal}, saw ${codes.join(", ") || "acceptance"}`);
        assert.equal(result.assembly, null);
    }
}

const state = `class Cell { n:int32; constructor(){this.n=0;} }
function see(x:Cell):void { const n=x.n; }
function write(x:mut<Cell>):void { x.n=1; }`;
const local = state.replace("class Cell", "class Cell implements ThreadBound");

for (const [name, use, permission] of [
    ["read", "see(x)", "Sync"],
    ["write", "write(x)", "Send"],
]) {
    test(`scoped ${name} requires ${permission} on the referent`, () => {
        const call = `export function run():void {
            let x=new Cell();
            scope(s=>{s.spawn(()=>{${use};});});
        }`;
        check(state + call);
        check(local + call, "SEND01");
    });
}

test("a transferred capture needs Send even if the job only reads it", () => {
    const call = `export function run():void {
        scope(s=>{const x=new Cell(); s.spawn(move(()=>{see(x);}));});
    }`;
    check(state + call);
    check(local + call, "SEND01");
});

test("a group token is usable only as the receiver of its own launch", () => {
    const call = `function pass(s:Group):void {s.spawn(()=>{});}
        export function run():void {scope(s=>{s.spawn(()=>{});});}`;
    check(call);
    check(call.replace("scope(s=>{s.spawn(()=>{});", "scope(s=>{pass(s);"), "ORIGIN02");
    check(call.replace("s=>{s.spawn(()=>{});}", "pass"));
    check(call.replace("s=>{s.spawn(()=>{});}", "s=>{scope(t=>{t.spawn(()=>{});});}"));
    check(call.replace("s=>{s.spawn(()=>{});}", "s=>{scope(t=>{s.spawn(()=>{});});}"), "ORIGIN02");
    check(call.replace("s=>{s.spawn(()=>{});}", "s=>{const r:borrow<Group>=s;r.spawn(()=>{});}"), "ORIGIN02");
    check("export function run(s:Group):void {s.spawn(()=>{});}", "ORIGIN02");
});

test("the exclusive loan lasts through join even when the parent still has access", () => {
    const call = `export function run():void {
        let x=new Cell();
        scope(s=>{s.spawn(()=>{write(x);});});
        see(x);
    }`;
    check(state + call);
    check(state + call.replace("});});", "});see(x);});"), "LOAN02");
});

test("a borrowed environment can reach a joined job but cannot be retained", () => {
    const hold = `attr(native({thread:"any", requires:"nothing"}), {
        f:native({keeps:true, calls:["later"], accepts:"native"})
    });
    declare function save(f:owned<()=>void>):void;`;
    const call = `export function run():void {
        const x=new Cell();
        scope(s=>{s.spawn(()=>{see(x);});});
    }`;
    check(state + hold + call);
    check(state + hold + call.replace("s.spawn", "save"), "ORIGIN02");
});

test("two workers share a read only until join", () => {
    const call = `export function run():void {
        let x=new Cell();
        scope(s=>{s.spawn(()=>{see(x);});s.spawn(()=>{see(x);});});
        write(x);
    }`;
    check(local + call, "SEND01");
    check(state + call);
    check(state + call.replace("});s.spawn", "});write(x);s.spawn"), "LOAN02");
});

test("the job has not started on a failed launch and its prepared loans end", () => {
    const call = `export function run():void {
        let x=new Cell();
        scope(s=>{try {s.spawn(()=>{write(x);});} catch(e){see(x);}});
    }`;
    check(state + call);
    check(state + call.replace("} catch", 'throw new Error("stop");} catch'), "LOAN02");
});

test("a job cannot borrow storage that ends before join", () => {
    const call = `export function run():void {
        scope(s=>{const x=new Cell();s.spawn(()=>{see(x);});});
    }`;
    check(state + call, "LOAN02");
    check(state + call.replace("s.spawn(()=>{see(x);})", "s.spawn(move(()=>{see(x);}))"));
});

const split = `function add(part:mut<Slice<int32>>, by:int32):void {part[0]+=by;}
export function run(flag:boolean):int32 {
    let counts:int32[]=[1,2,3,4];
    let [a,b]:mut<Slice<int32>> = counts.split(2);
    scope(s=>{s.spawn(()=>{add(a,1);});add(b,2);});
    return counts[0]+counts[2];
}`;

test("jobs keep the split proof through join", () => {
    check(split);
    check(split.replace("add(b,2)", "add(a,2)"), "LOAN02");
    const two = split.replace("add(b,2);", "s.spawn(()=>{add(b,2);});");
    check(two);
    check(two.replace("add(b,2)", "add(a,2)"), "LOAN02");
});

for (const [name, body] of [
    ["a conditional launch", "if(flag){s.spawn(()=>{add(a,1);});}"],
    ["a catch path after handoff", "try {s.spawn(()=>{add(a,1);});throw new Error('stop');} catch(e){add(b,2);}"],
]) {
    test(`jobs keep loan obligations on ${name}`, () => {
        const source = split.replace("s.spawn(()=>{add(a,1);});", body);
        check(source);
        check(source.replace("add(b,2)", "add(a,2)"), "LOAN02");
    });
}

test("a loop cannot reuse a loan before join", () => {
    const each = split.replace(
        "scope(s=>{s.spawn(()=>{add(a,1);});add(b,2);});",
        "while(flag){scope(s=>{s.spawn(()=>{add(a,1);});});}",
    );
    check(each);
    check(split.replace("s.spawn(()=>{add(a,1);});", "while(flag){s.spawn(()=>{add(a,1);});}"), "LOAN02");
});
