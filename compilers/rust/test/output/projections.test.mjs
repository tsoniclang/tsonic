import assert from "node:assert/strict";
import test from "node:test";
import { checkClient, emit, emitText } from "./source.mjs";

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

test("only the active right operand can see a short-circuit payload", () => {
    const { body, project } = example(`
        type Good={n:int32};
        type Other={text:string};
        function positive(n:int32):boolean {
            if(n<0){throw new Error("negative");}
            return n>0;
        }
        function accept(x:Good|Other):boolean {return is<Good>(x) && positive(x.n);}
        function allow(x:Good|null):boolean {return x===null || positive(x.n);}
        export function run(n:int32):boolean {
            const good:Good={n};
            const other:Other={text:"none"};
            return !accept(other) && allow(null) && accept(good) && allow(good);
        }
    `);
    assert.match(body, /matches!\(x, \w+::Good\((\w+)\) if positive\(\1\.n\)\?\)/);
    assert.match(body, /!matches!\(x, Some\((\w+)\) if !\(positive\(\1\.n\)\?\)\)/);
    assert.doesNotMatch(body, /unreachable!|\.unwrap\(/);
    checkClient(project, "assert!(library::run(1)?);assert!(!library::run(0)?);assert!(library::run(-1).is_err());");
});

test("a final copy of a different root stays in the call after a mutable argument", () => {
    const { body, project } = example(`
        function push(dest:mut<string[]>, item:owned<string>):void {dest.push(move(item));}
        export function run():boolean {
            const word="word";
            let names:string[]=[];
            push(names, word);
            return names[0]===word;
        }
    `);
    assert.match(body, /push\(&mut names, word\.to_owned\(\)\)/);
    checkClient(project, "assert!(library::run()?);");
});

test("an indirect call saves a copy of a loaned argument without moving the referent", () => {
    const { body, project } = example(`
        import { Clone } from "lang:capabilities";
        type Listener<T> = { handler: (item:T) => boolean };
        function notify<T extends Clone>(listener:Listener<T>, item:T):boolean {
            return listener.handler(item.clone());
        }
        function matches(item:string):boolean {return item==="read";}
        export function run():boolean {
            const listener:Listener<string>={handler:matches};
            return notify<string>(listener,"read");
        }
    `);
    assert.doesNotMatch(body, /let \w+ = \*item;/);
    checkClient(project, "assert!(library::run());");
});

test("a compound decision binds both stable places and keeps the skipped call lazy", () => {
    const { body, project } = example(`
        type Left={n:int32};
        type Right={m:int32};
        type Missing={empty:boolean};
        function ok(n:int32):boolean {if(n<0){throw new Error("negative");} return n>0;}
        function score(x:Left|null, y:Right|Missing):int32 {
            if(x!==null && is<Right>(y) && ok(x.n)){
                return x.n+y.m;
            }
            return 0;
        }
        export function run(n:int32):int32 {
            const x:Left={n};
            const y:Right={m:2};
            const missing:Missing={empty:true};
            return score(null,y)+score(x,missing)+score(x,y);
        }
    `);
    assert.match(body, /if let Some\(\w+\) = [^\n]+ && let [^\n]+::Right\(\w+\)/);
    assert.doesNotMatch(body, /unreachable!\(\)|\.unwrap\(\)/);
    checkClient(
        project,
        "assert_eq!(library::run(3)?,5);assert_eq!(library::run(0)?,0);assert!(library::run(-1).is_err());",
    );
});

test("a terminating disjunction exports both loans without repeating its failure path", () => {
    const { body, project } = example(`
        type Point={n:int32};
        function add(x:Point|null, y:Point|null, enabled:boolean):int32 {
            if(!enabled || x===null || y===null){return -17;}
            return x.n+y.n;
        }
        export function run(enabled:boolean):int32 {
            const a:Point={n:3};
            const b:Point={n:4};
            return add(a,b,enabled)+add(null,b,enabled)+add(a,null,enabled);
        }
    `);
    assert.match(body, /let \(\w+, \w+\) = if enabled && let Some\(/);
    assert.equal(body.match(/17i32/g)?.length, 1);
    assert.doesNotMatch(body, /unreachable!\(\)|\.unwrap\(\)/);
    checkClient(project, "assert_eq!(library::run(true),-27);assert_eq!(library::run(false),-51);");
});

test("a value choice keeps an unrelated predicate between its two payload reads", () => {
    const { body, project } = example(`
        type Reading={n:int32};
        function fits(x:Reading|null, floor:int32):int32 {
            return x!==null && x.n>floor ? x.n : floor;
        }
        export function run(n:int32):int32 {
            const x:Reading={n};
            return fits(x,4)+fits(null,2);
        }
    `);
    assert.match(body, /if let Some\((\w+)\) = [^\n]+ && \1\.n > floor/);
    assert.doesNotMatch(body, /unreachable!\(\)|\.unwrap\(\)/);
    checkClient(project, "assert_eq!(library::run(7),9);assert_eq!(library::run(2),6);");
});

test("a method accepts the transferred local without a second binding", () => {
    const { body, project } = example(`
        class Row {
            x:int32;
            constructor(n:int32){this.x=n;}
        }
        class Sink {
            put(row:owned<Row>):int32 {return row.x;}
        }
        export function run(n:int32):int32 {
            const sink=new Sink();
            let row=new Row(n);
            row.x+=1;
            return sink.put(move(row));
        }
    `);
    assert.doesNotMatch(body, /let \w+ = row;/);
    assert.match(body, /\.put\(row\)/);
    checkClient(project, "assert_eq!(library::run(3),4);");
});

test("a stable loan stays on the argument when another argument runs a call", () => {
    const { body, project } = example(`
        class Printer {
            read(line:string, ok:boolean):boolean {return ok && line==="word";}
        }
        function test(line:string):boolean {return line==="word";}
        export function run():boolean {
            const printer=new Printer();
            const line="word";
            return printer.read(line,test(line));
        }
    `);
    assert.doesNotMatch(body, /let \w+ = &line;/);
    checkClient(project, "assert!(library::run());");
});

test("a complementary match in an else block retains a payload named Environment", () => {
    const { body, project } = example(`
        class Environment {
            readonly n:int32;
            constructor(n:int32) {this.n=n;}
        }
        class Other {
            readonly k:int32;
            constructor(k:int32) {this.k=k;}
        }
        function read(skip:boolean, value:Environment|Other):int32 {
            if(skip){return 0;}
            else if(is<Environment>(value)){return value.n+value.n;}
            else{return value.k+value.k;}
        }
        export function run():int32 {
            const a=new Environment(10);
            const b=new Other(11);
            return read(false,a)+read(false,b)+read(true,a);
        }
    `);
    assert.doesNotMatch(body, /else match|\b_\.(?:n|k)\b/);
    assert.match(body, /::Environment\(environment\)/);
    checkClient(project, "assert_eq!(library::run(),42);");
});

test("a tested interface in a loan option keeps its existing reference", () => {
    const { body, project } = example(`
        interface Read { value():int32; }
        class Answer implements Read { value():int32 {return 42;} }
        function read(input:Read|null):int32 { return input === null ? 0 : input.value(); }
        function via(input:Read):int32 { return read(input)+read(null); }
        export function run():int32 { const a=new Answer();return via(a); }
    `);
    assert.doesNotMatch(body, /&\*\*\w+\)\.value\(/);
    checkClient(project, "assert_eq!(library::run(),42);");
});

test("concrete lookups survive a local called at and direct raises return the error inline", () => {
    const { body, project } = example(`
        export function first(rows:int32[], at:boolean):int32 {
            if (!at) {throw new Error("absent");}
            return rows[0];
        }
    `);
    assert.match(body, /\bat as slice_at\b/);
    assert.match(body, /\bslice_at\(rows, 0\)\?/);
    assert.doesNotMatch(body, /let ts0_error =/);
    assert.match(body, /return Err\(literal_failure!\("absent"\)\);/);
    checkClient(
        project,
        "assert_eq!(library::first(&vec![4],true)?,4);assert!(library::first(&vec![4],false).is_err());assert!(library::first(&vec![],true).is_err());",
    );
});

test("a closed reader borrows the whole enum through calls and reads the selected field", () => {
    const { project, body } = example(`
type Point = {x:int32,y:int32};
type Missing = {reason:string};
function total(item:Point|Missing):int32 {
    return is<Point>(item) ? item.x+item.y : -1;
}
function forward(item:Point|Missing):int32 {return total(item);}
function twice(item:owned<Point|Missing>):int32 {
    return forward(item)+total(item);
}
export function run(take:boolean):int32 {
    const p:Point={x:3,y:4};
    const m:Missing={reason:"missing"};
    if(take) return twice(p);
    return twice(m);
}`);
    assert.match(body, /fn total\(item: &(?:PointOrMissing|MissingOrPoint)\)/);
    assert.match(body, /fn forward\(item: &(?:PointOrMissing|MissingOrPoint)\)/);
    assert.match(body, /total\(item\)/);
    assert.doesNotMatch(body, /(?:PointOrMissing|MissingOrPoint)Loan|Clone::clone|\.(?:clone|to_owned)\(\)/);
    checkClient(project, "assert_eq!(library::run(true),14);assert_eq!(library::run(false),-2);");
});

test("an entry with unknown callers and a forwarded loan keep the view", () => {
    const { body } = example(`
function inspect(x:int32|string):boolean {return is<int32>(x);}
export function read(x:int32|string):boolean {return inspect(x);}`);
    assert.match(body, /fn read\(x: \w+Loan\)/);
    assert.match(body, /fn inspect\(x: \w+Loan\)/);
});

test("a copied text arm stays lent when forming a complete enum would add a clone", () => {
    const { body, project } = example(`
function check(x:int32|string):boolean {return is<string>(x);}
export function run(x:string):boolean {return check(x);}`);
    assert.match(body, /fn check\(x: \w+Loan\)/);
    assert.doesNotMatch(body, /Clone::clone|\.(?:clone|to_owned)\(\)/);
    checkClient(project, 'assert!(library::run("s"));');
});

test("two nested choices build the selected owner before lending the complete optional", () => {
    const { project, body } = example(`
type Row = {x:string|int32|null};
function inspect(x:string|int32|null):boolean {return is<string>(x);}
function decide(a:Row,b:Row,flag:boolean):boolean {
    return inspect(flag ? a.x ?? b.x : b.x ?? a.x);
}
export function run(flag:boolean):boolean {
    const a:Row={x:null};
    const b:Row={x:"yes"};
    return decide(a,b,flag);
}`);
    assert.match(body, /fn inspect\(x: &Option</);
    assert.doesNotMatch(body, /\w+Loan/);
    assert.match(body, /inspect\(&\w+\)/);
    assert.doesNotMatch(body, /inspect\(&[^)]*clone/);
    checkClient(project, "assert!(library::run(true));assert!(library::run(false));");
});

test("a binary guard exports its other payload once after a returning arm", () => {
    const { body, project } = example(`
type A = {a:int32};
type B = {b:int32};
function same(x:A|B,y:A|B):boolean {
    if(is<A>(x)) return is<A>(y) && x.a===y.a && x.a>0;
    return is<B>(y) && x.b===y.b && x.b>0;
}
function inverted(x:A|B):int32 {
    if(!is<A>(x)) return x.b+x.b;
    return x.a+x.a;
}
export function run(left:boolean,right:boolean):int32 {
    const a:A={a:5};
    const b:B={b:7};
    const x:A|B=left?a:b;
    const y:A|B=right?a:b;
    return same(x,y) ? inverted(x) : 0;
}`);
    assert.equal(body.match(/let \w+ = match x \{/g)?.length, 2);
    assert.equal(body.match(/\bmatch x\b/g)?.length, 2);
    assert.equal(body.match(/::[AB]\((\w+)\) => \1,/g)?.length, 2);
    assert.doesNotMatch(body, /unreachable!\(\)|matches!\(x,/);
    assert.equal(body.match(/matches!\(y, \w+::[AB]\(\w+\) if /g)?.length, 2);
    checkClient(
        project,
        "assert_eq!(library::run(true,true),10);assert_eq!(library::run(false,false),14);assert_eq!(library::run(false,true),0);assert_eq!(library::run(true,false),0);",
    );
});

test("a borrowed result and a declared loan preserve the whole enum across calls", () => {
    const { body, project } = example(`
function retain(x:int32|string):borrow<int32|string,x>{return x;}
function read(x:int32|string):int32{return is<int32>(x)?x:0;}
function go(x:owned<int32|string>):int32 {
    const saved:borrow<int32|string> = retain(x);
    return read(saved)+read(retain(x));
}
export function run():int32{return go(4)+go("s");}`);
    assert.match(body, /fn retain[^\n]*\(x: &[^\n]*\) -> &/);
    assert.doesNotMatch(body, /\w+Loan|\.(?:clone|to_owned)\(\)|Clone::clone/);
    checkClient(project, "assert_eq!(library::run(),8);");
});

test("a returned loan with a borrowed payload keeps its view even beside a whole source", () => {
    const { body, project } = example(`
function retain(x:int32|string):borrow<int32|string,x>{return x;}
function flag(x:int32|string):boolean{return is<string>(x);}
function go(x:owned<int32|string>,y:string):boolean {
    return flag(retain(x)) || flag(retain(y));
}
export function run(y:string):boolean {return go(1,y);
}`);
    assert.match(body, /fn retain[^\n]*Loan[^\n]*-> [^\n]*Loan/);
    assert.doesNotMatch(body, /\.clone\(\)|Clone::clone/);
    checkClient(project, 'assert!(library::run("s"));');
});

test("an implicit local can lend its entire enum field to repeated calls", () => {
    const { body, project } = example(`
type A={a:string};
type B={b:int32};
type Box={content:A|B};
function read(x:A|B):int32{return is<A>(x)?1:x.b;}
function twice(box:Box):int32 {
    const part = box.content;
    return read(part)+read(part);
}
export function run():int32 {
    const b:B={b:7};
    const box:Box={content:b};
    return twice(box);
}`);
    assert.match(body, /fn read\(x: &\w+\)/);
    assert.doesNotMatch(body, /\w+Loan|Clone::clone|\.(?:clone|to_owned)\(\)/);
    checkClient(project, "assert_eq!(library::run(),14);");
});

test("a saved conversion of a Copy payload uses the complete formal before a later mutable argument", () => {
    const { body, project } = example(`
type Start={position:uint32};
type End={offset:uint32};
type Row={at:Start};
type State={count:uint32};
class Query {
    readonly item:Start|End;
    constructor(item:Start|End,state:mut<State>){
        this.item=item;
        state.count+=1;
    }
}
function read(row:Row,state:mut<State>):uint32{
    const value=new Query(row.at,state);
    return is<Start>(value.item)?value.item.position:0;
}
export function run():uint32{
    const at:Start={position:7};
    const row:Row={at};
    let state:State={count:0};
    return read(row,state)+state.count;
}`);
    assert.match(body, /fn new\(item: &\w+/);
    assert.doesNotMatch(body, /\w+Loan/);
    checkClient(project, "assert_eq!(library::run(),8);");
});

test("borrowed union items keep the element reference in direct and effectful loops", () => {
    const { body, project } = example(`
type Item=int32|string;
function direct():int32 {
    const items:Item[]=[4,"s",7];
    let total:int32=0;
    for (const item of items) {
        if (is<int32>(item)) total+=item; else total+=1;
    }
    return total;
}
function collect(items:Item[]):int32 {
    let result:Item[]=[];
    for (const item of items) result.push(item);
    return result.len()===3?1:0;
}
export function run():int32{
    let values:Item[]=[3,"t"];
    values.push(7);
    return direct()+collect(values);
}`);
    assert.match(body, /for item in &items/);
    assert.match(body, /let item = &items\[index\];/);
    assert.doesNotMatch(body, /\w+Loan\b/);
    checkClient(project, "assert_eq!(library::run(),13);");
});

test("an input can hide lifetimes while a loan survives a write to its sibling's backing", () => {
    const { project, diagnostic } = emit(`
class Pair {
    left: borrow<string,a>;
    right: borrow<string,b>;
    constructor(a:string,b:string){this.left=a;this.right=b;}
}
function equal(pair:Pair):boolean{return pair.left===pair.right;}
export function run(a:string):string{
    let b="other";
    const pair=new Pair(a,b);
    if(equal(pair))return "equal";
    const first:borrow<string> = pair.left;
    b="new";
    return first;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /struct Pair<'a, 'b>/);
    assert.match(code, /fn equal\(pair: &Pair\)/);
    assert.match(code, /fn new<'a, 'b>\([^)]*\) -> Pair<'a, 'b>/);
    checkClient(project, 'assert_eq!(library::run("left").as_str(),"left");');
});

test("an exclusive outer reference preserves the lifetime of the loan behind it", () => {
    const { project, diagnostic } = emit(`
class View {
    text:borrow<string,s>;
    constructor(s:string){this.text=s;}
}
class Handle {
    view:mut<View,v>;
    constructor(v:mut<View>){this.view=v;}
}
function same(handle:mut<Handle>,word:string):boolean{return handle.view.text===word;}
export function run(text:string):boolean{
    let v=new View(text);
    let handle=new Handle(v);
    return same(handle,text) && v.text===text;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /struct Handle<'a, 'b>/);
    assert.match(code, /view: &'a mut View<'b>/);
    assert.match(code, /fn same\(handle: &mut Handle, word: &str\)/);
    checkClient(project, 'assert!(library::run("x"));');
});

test("recursive loans keep their declared lifetime through an inferred parameter", () => {
    const { project, diagnostic } = emit(`
class Node {
    n:int32;
    up:mut<Node[],up>;
    constructor(n:int32,up:mut<Node[]>){this.n=n;this.up=up;}
}
function read(head:mut<Node>):int32{
    const prior:borrow<Node> = head.up[0].up[0];
    head.n=1;
    return prior.n;
}
export function run(n:int32):int32{
    let start:Node[]=[];
    let first:Node[]=[new Node(n,start)];
    let second:Node[]=[new Node(2,first)];
    let head=new Node(3,second);
    return read(head);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(code, /fn read\(head: &mut Node\)/);
    assert.match(code, /struct Node<'a>/);
    checkClient(project, "assert_eq!(library::run(6)?,6);");
});

test("a generic reader can borrow the payload of a trait object provider", () => {
    const { project, diagnostic } = emit(`
interface Read { get():borrow<string,this>; }
class Word implements Read {
    readonly text:borrow<string,s>;
    constructor(s:string){this.text=s;}
    get():borrow<string,this>{return this.text;}
}
function first<T>(xs:T[]):borrow<T,xs>{return xs[0];}
function equal(row:Read,text:string):boolean{return row.get()===text;}
export function run(text:string):boolean{
    const words:Word[]=[new Word(text)];
    return equal(first(words),text);
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(f => f.text).join("\n");
    assert.match(code, /dyn Read/);
    assert.doesNotMatch(code, /words: (?:&)?Vec<Word<'_>>/);
    checkClient(project, 'assert!(library::run("word")?);');
});

test("a borrowed optional predicate reads its field only on presence and keeps other fallbacks", () => {
    const { body, project } = example(`
        type Flag={once:boolean};
        function active(x:Flag|null,always:boolean):boolean {return always || (x!==null ? x.once : false);}
        function otherwise(x:Flag|null):boolean {return x===null ? true : x.once;}
        export function run():boolean {
            const f:Flag={once:true};
            const g:Flag={once:false};
            return active(f,false) && !active(g,false) && !active(null,false) && active(null,true) && otherwise(null) && !otherwise(g);
        }
    `);
    assert.match(body, /always \|\| x\.as_ref\(\)\.is_some_and\(\|(\w+)\| \1\.once\)/);
    assert.match(body, /!matches!\(x, Some\((\w+)\) if !\(\1\.once\)\)/);
    checkClient(project, "assert!(library::run());");
});

test("private reads of small Copy records use values unless their address escapes", () => {
    const { body, project } = example(`
        import { Copy } from "lang:capabilities";
        class Key implements Copy {
            readonly position:uint32;
            constructor(n:uint32){this.position=n;}
        }
        class Wide implements Copy {
            readonly a:uint64; readonly b:uint64; readonly c:uint64;
            constructor(n:uint64){this.a=n;this.b=n;this.c=n;}
        }
        function at(key:Key):uint32{return key.position;}
        function borrowed(key:Key):borrow<Key,key>{return key;}
        function first(wide:Wide):uint64{return wide.a;}
        export function run(n:uint32):uint32{
            const key=new Key(n);
            const wide=new Wide(1);
            if(first(wide)!==1){return 0;}
            return at(borrowed(key));
        }
    `);
    assert.match(body, /fn at\(key: Key\)/);
    assert.match(body, /fn borrowed[^\n]*\(key: &[^)]*Key\) -> &/);
    assert.match(body, /fn first\(wide: &Wide\)/);
    checkClient(project, "assert_eq!(library::run(7),7);");
});

test("consecutive changes of union tags keep the initial exclusions and copy only once", () => {
    const { body, project } = example(`
        type Left={name:string};
        type Right={count:int32};
        type Other={value:boolean};
        function narrow(x:Left|Right|null):Left|Other|null {
            if(x===null || is<Left>(x)){return x;}
            return null;
        }
        export function run(n:int32):boolean{
            const l:Left={name:"name"};
            const r:Right={count:n};
            const value=narrow(n===0?null:n===1?l:r);
            return value!==null && is<Left>(value) && value.name==="name";
        }
    `);
    const fn = body.match(/fn narrow\([^]*?\n\}/)[0];
    assert.doesNotMatch(fn, /match\s+match/);
    assert.match(fn, /None => None/);
    assert.match(fn, /unreachable!\("excluded union arm"\)/);
    assert.equal((fn.match(/\.clone\(\)/g) ?? []).length, 1);
    checkClient(project, "assert!(!library::run(0));assert!(library::run(1));assert!(!library::run(2));");
});

test("an already staged replacement survives the old end without a second local", () => {
    const { body, project } = example(`
        import { drop } from "lang:classes";
        import { UnsafeCell, enclose, access, inspect } from "lang:cell";
        import { unsafe } from "lang:unsafe";
        class Trace {
            digits:UnsafeCell<int32>;
            constructor(){this.digits=enclose<int32>(0);}
            add(n:int32):void {
                let d:mut<int32> = unsafe(()=>access(this.digits));
                d=d*10+n;
            }
            value():int32{return unsafe(()=>inspect(this.digits));}
        }
        class Item {
            trace:borrow<Trace,trace>;
            id:int32;
            constructor(trace:Trace,id:int32){this.trace=trace;this.id=id;}
            @drop close(this:mut<Item>):void{this.trace.add(this.id);}
        }
        function item(trace:Trace,fail:boolean):origins<Item,trace>{
            trace.add(2);
            if(fail){throw new Error("stop");}
            return new Item(trace,3);
        }
        export function run(fail:boolean):int32{
            const log=new Trace();
            try{
                let current=new Item(log,1);
                current=item(log,fail);
                log.add(4);
            }catch(e){log.add(5);}
            return log.value();
        }
    `);
    const fn = body.match(/fn run\([^]*?\n\}/)[0];
    assert.doesNotMatch(fn, /let (\w+) = match [^;]*item\([^]*?\n\s*\};\s*let \w+ = \1;/);
    checkClient(project, "assert_eq!(library::run(false),2143);assert_eq!(library::run(true),215);");
});

test("a stable optional keeps its guard binding through loop tests and bodies", () => {
    const { body, project } = example(`
        function sum(input:int32[]|null):int32 {
            if(input===null){return 0;}
            let total:int32=0;
            for(let i:uint32=0;i<input.len();i+=1){total+=input[i];}
            return total;
        }
        export function run():int32{
            const input:int32[]=[2,5,7];
            return sum(input)+sum(null);
        }
    `);
    const fn = body.match(/fn sum\([^]*?\n\}/)[0];
    assert.match(fn, /let Some\(/);
    assert.doesNotMatch(fn, /\.unwrap\(\)|unreachable!\(\)/);
    checkClient(project, "assert_eq!(library::run()?,14);");
});

test("the inner arm of a tested variant binds in the same lazy chain", () => {
    const { body, project } = example(`
        type Left={n:int32};
        type Right={m:int32};
        type Group={value:Left|Right};
        type Missing={empty:boolean};
        function score(x:Group|Missing):int32{
            if(is<Group>(x)&&is<Left>(x.value)){return x.value.n;}
            return 0;
        }
        export function run():int32 {
            const l:Left={n:7};const r:Right={m:2};
            const a:Group={value:l};const b:Group={value:r};
            const c:Missing={empty:true};
            return score(a)+score(b)+score(c);
        }
    `);
    const fn = body.match(/fn score\([^]*?\n\}/)[0];
    assert.match(fn, /if let [^\n]+::Group\(\w+\) = [^\n]+ && let [^\n]+::Left\(\w+\)/);
    assert.doesNotMatch(fn, /unreachable!\(\)|matches!\(/);
    checkClient(project, "assert_eq!(library::run(),7);");
});

test("a selected immediate transfer is bound by the branch and delayed work keeps its order", () => {
    const { body, project } = example(`
        type Pair={left:int32,right:int32};
        function choose(ok:boolean):Pair|string {
            const pair:Pair={left:19,right:23};
            if(ok){return pair;}
            return "missing";
        }
        function take(ok:boolean):Pair {
            const row=choose(ok);
            if(is<Pair>(row)){return row;}
            throw new Error("missing");
        }
        function check(row:owned<Pair|string>, fail:boolean):Pair {
            if(is<Pair>(row)){
                if(fail){throw new Error("early");}
                return row;
            }
            throw new Error("missing");
        }
        export function run(ok:boolean,fail:boolean):int32 {
            const pair=take(ok);
            const next=check(choose(true),fail);
            return pair.left+next.right;
        }
    `);
    const take = body.match(/fn take\([^]*?\n\}/)[0];
    assert.match(take, /if let \w+::Pair\((\w+)\) = row \{\s*return Ok\(\1\)/);
    assert.doesNotMatch(take, /unreachable!|matches!|\.clone\(/);
    checkClient(
        project,
        "assert_eq!(library::run(true,false)?,42);assert!(library::run(false,false).is_err());assert!(library::run(true,true).is_err());",
    );
});

test("disjunctions keep conjunctions together and typed additions use inferred literals", () => {
    const { body, project } = example(`
        export function run(a:boolean,b:boolean,c:boolean,d:boolean):uint32{
            let count:uint32=0;
            if(a || b || (c && d) || !d){count+=1;}
            return count;
        }
    `);
    assert.match(body, /a \|\| b \|\| \(c && d\) \|\| !d/);
    assert.match(body, /count \+= 1;/);
    checkClient(
        project,
        "assert_eq!(library::run(false,false,false,true),0);assert_eq!(library::run(false,false,true,true),1);",
    );
});

test("a nested guard exports the child alone unless the continuation reads the parent", () => {
    const { body, project } = example(`
        type Left={n:int32};
        type Right={other:int32};
        type Group={value:Left|Right, offset:int32};
        type Missing={empty:boolean};
        function child(x:Group|Missing):int32 {
            if(!is<Group>(x)||!is<Left>(x.value)){return 0;}
            return x.value.n + x.value.n;
        }
        function both(x:Group|Missing):int32 {
            if(!is<Group>(x)||!is<Left>(x.value)){return 0;}
            return x.offset + x.value.n + x.offset;
        }
        export function run():int32 {
            const left:Left={n:6};const right:Right={other:2};
            const a:Group={value:left,offset:3};const b:Group={value:right,offset:4};
            const c:Missing={empty:true};
            return child(a)+both(a)+child(b)+both(b)+child(c)+both(c);
        }
    `);
    const child = body.match(/fn child\([^]*?\n\}/)[0];
    const both = body.match(/fn both\([^]*?\n\}/)[0];
    assert.match(
        child,
        /let (\w+) = if let [^\n]+::Group\((\w+)\) = x\s+&& let [^\n]+::Left\(\1\) = &\2\.value\s*\{\s*\1\s*\} else \{/,
    );
    assert.match(both, /let \(\w+, \w+\) = if let /);
    assert.doesNotMatch(child + both, /unreachable!\(\)|\.unwrap\(\)/);
    checkClient(project, "assert_eq!(library::run(),24);");
});

test("a guarded list supplies its existing reference to immediate read parameters", () => {
    const { body, project } = example(`
        function at(rows:int32[], i:uint32):int32 {return rows[i];}
        function sum(input:int32[]|null):int32 {
            if(input===null){return 0;}
            return at(input,0)+at(input,1);
        }
        export function run():int32 {
            const rows:int32[]=[20,22];
            return sum(rows)+sum(null);
        }
    `);
    const fn = body.match(/fn sum\([^]*?\n\}/)[0];
    assert.match(fn, /let Some\((\w+)\)[^]*at\(\1, 0u32\)[^]*at\(\1, 1u32\)/);
    assert.doesNotMatch(fn, /&\*\w+/);
    checkClient(project, "assert_eq!(library::run()?,42);");
});

test("a mutable field below an optional borrows that field and uses the local type name", () => {
    const { body, project } = example(`
        type AccumulatedPaymentInformation = {
            amountAlreadyIncludedInAccountBalance: int32,
            outstandingInvoices: int32
        };
        function clear(payment: mut<AccumulatedPaymentInformation|null>): void {
            if (payment !== null) {
                payment.amountAlreadyIncludedInAccountBalance = 0;
            }
        }
        export function run(): int32 {
            let payment: AccumulatedPaymentInformation|null = {
                amountAlreadyIncludedInAccountBalance: 37, outstandingInvoices: 5
            };
            clear(payment);
            if (payment === null) return -1;
            return payment.amountAlreadyIncludedInAccountBalance + payment.outstandingInvoices;
        }`);
    const clear = body.match(/fn clear\([^]*?\n\}/)[0];
    assert.match(clear, /Some\(AccumulatedPaymentInformation \{\s+ref mut amount_already_included_in_account_balance,/);
    assert.match(clear, /None => unreachable!\(\)/);
    assert.doesNotMatch(clear, /Some\(crate::|\.clone\(/);
    assert.deepEqual(
        clear.split("\n").filter(line => line.length > 120),
        [],
    );
    checkClient(project, "assert_eq!(library::run(), 5);");
});

test("a chain of different tags on a stable local uses one match", () => {
    const { body, project } = example(
        [
            "type First={a:int32}; type Second={b:int32}; type Third={c:int32};",
            "function score(row:First|Second|Third):int32 {",
            "    return is<First>(row)?row.a:is<Second>(row)?row.b:0;",
            "}",
            "export function run():int32 {",
            "    const a:First={a:19}; const b:Second={b:23}; const c:Third={c:0};",
            "    return score(a)+score(b)+score(c);",
            "}",
        ].join("\n"),
    );
    assert.equal(body.match(/\bmatch &?row \{/g)?.length, 1);
    assert.match(body, /::First\(\w+\) => [^,]+,\s*\w+::Second\(\w+\) =>/);
    checkClient(project, "assert_eq!(library::run(),42);");
});

test("whole optional alternatives keep fallible calls in the caller", () => {
    const { body, project } = example(
        [
            "function fallback(n:int32):int32|null {if(n<0) throw new Error('negative'); return n;}",
            "function choose(a:int32|null,b:int32|null):int32|null { return a??b; }",
            "function checked(a:int32|null,n:int32):int32|null { return a??fallback(n); }",
            "export function run(n:int32):int32 {return checked(choose(null,42),n)??0;}",
        ].join("\n"),
    );
    assert.match(body, /a\.or\(b\)/);
    assert.match(body, /None => fallback\(n\)\?/);
    checkClient(project, "assert_eq!(library::run(-1).unwrap(),42);");
});

test("a local continue advances the selected range and nested ranges restore the outer target", () => {
    const { body, project } = example(`
        export function rounds(n: int32): int32 {
            let result: int32 = 0;
            for (let i: int32 = 0; i < n; i += 1) {
                for (let j: int32 = 0; j < n; j += 1) {
                    if (i === j) continue;
                    result += 1;
                }
                if (i === 1) continue;
                result += 10;
            }
            return result;
        }`);
    assert.match(body, /for i in 0\.\.n/);
    assert.match(body, /for j in 0\.\.n/);
    assert.equal(body.match(/continue;/g)?.length, 2);
    assert.doesNotMatch(body, /'step\d+/);
    checkClient(project, "assert_eq!(library::rounds(3), 26); assert_eq!(library::rounds(0), 0);");
});

test("a borrowed optional predicate preserves both constant alternatives and short circuits", () => {
    const { body, project } = example(`
        function below(value: int32 | null, bound: int32): boolean {
            return value !== null && value < bound;
        }
        function absentOrAbove(value: int32 | null, bound: int32): boolean {
            return value === null || value > bound;
        }
        export function run(n: int32): boolean {
            return !below(null, n) && below(2, n) && absentOrAbove(null, n) &&
                   absentOrAbove(4, n) && !absentOrAbove(3, n);
        }`);
    assert.match(body, /matches!\([^)]*Some\(\w+\) if /);
    assert.match(body, /!matches!\(/);
    assert.doesNotMatch(body, /None => (true|false)/);
    checkClient(project, "assert!(library::run(3)); assert!(!library::run(2));");
});

test("a machine read of a stored scalar union follows its address once", () => {
    const { project, body } = example(`
        import { UnsafeCell, enclose, inspect } from "lang:cell";
        import { unsafe } from "lang:unsafe";
        class CellOwner {
            readonly data: UnsafeCell<int32 | null>;
            constructor(n: int32 | null) { this.data = enclose<int32 | null>(n); }
            read(this: CellOwner): borrow<int32 | null, this> {
                return unsafe(() => inspect(this.data));
            }
        }
        export function run(ready: boolean): int32 {
            const owner = new CellOwner(ready ? 42 : null);
            return owner.read() ?? -1;
        }`);
    assert.doesNotMatch(body, /\*\*\s*\{[^}]*inspect\(/);
    checkClient(project, "assert_eq!(library::run(true), 42); assert_eq!(library::run(false), -1);");
});

test("a retained string can outlive the caller's value and an optional loan owns only the chosen arm", () => {
    const { project, diagnostic } = emit(`
import { Map } from "common:collections";
class Saved {
    readonly text: string;
    constructor(text: owned<string>) { this.text = text; }
    read(): borrow<string, this> { return this.text; }
}
function select(value: string): string {
    switch (value) {
        case "kept": return "match";
        default: return "miss";
    }
}
export function example(): string {
    let words = new Map<string, string>();
    const input = "kept";
    const saved = new Saved(input);
    words.set(input, select(saved.read()));
    const word = words.get(input) ?? "absent";
    return word + "/" + input + "/" + saved.read();
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.doesNotMatch(text, /\.as_str\(\)|\.cloned\(\)/);
    checkClient(project, 'assert_eq!(library::example().unwrap(), "match/kept/kept");');
});

test("an owned copy saved as an optional input lends its string slice", () => {
    const { project, diagnostic } = emitText(`
function measure(text:string|null):uint32 {
    return text === null ? 0 : text.byteCount();
}
export function length():uint32 {
    const word = "foo";
    return measure(word.clone());
}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "app/main.rs").text;
    assert.match(text, /text: Option<&str>/);
    checkClient(project, "assert_eq!(library::length(), 3);");
});

test("a first argument copies its source before a nested argument moves it", () => {
    const { project, diagnostic } = emit(`
class Member {
    readonly name: string;
    constructor(name: owned<string>) { this.name = name; }
}
class Subject {
    readonly value: Member | null;
    constructor(value: Member | null) { this.value = value; }
}
class Named {
    readonly name: string;
    readonly subject: Subject;
    constructor(name: owned<string>, subject: Subject) { this.name = name; this.subject = subject; }
}
export function run(name: owned<string>): boolean {
    const result = new Named(name, new Subject(new Member(name)));
    const member = result.subject.value;
    return member !== null && member.name === result.name;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const body = project.files.find(row => row.path === "app/main.rs").text;
    const copy = body.indexOf("name.to_owned()");
    assert.ok(copy >= 0 && copy < body.indexOf("Member::new("), body);
    checkClient(project, 'assert!(library::run(String::from("kept")));');
});
