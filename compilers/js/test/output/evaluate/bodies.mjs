import { bits, text, Writer } from "../../support/writer.mjs";

const integers = ["int32", "uint8", "int16", "uint32", "int64", "uint64"],
    floats = ["float64", "float32"];
const numbers = [...integers, ...floats];
const variable = type => "v" + type;
const width = type => Number(type.match(/\d+/)[0]);

const wrapping = { "+": "wrappingAdd", "-": "wrappingSubtract", "*": "wrappingMultiply" };

const common = `
    import { reference, drop } from "lang:classes";
    import { wrappingAdd, wrappingSubtract, wrappingMultiply, wrappingNegate } from "lang:arithmetic";
    class Log {
        stop:int32; counted:int32; items:int32[4096];
        longCount:int32; longs:uint64[512]; floatCount:int32; floats:float64[512];
        constructor(){
            this.stop=0; this.counted=0; this.items=new int32[4096]();
            this.longCount=0; this.longs=new uint64[512]();
            this.floatCount=0; this.floats=new float64[512]();
        }
    }
    function note(log:mut<Log>, n:int32):void {log.items[uint32(log.counted)]=n; log.counted+=1;}
    function long(log:mut<Log>, n:uint64):void {log.longs[uint32(log.longCount)]=n; log.longCount+=1;}
    function real(log:mut<Log>, n:float64):void {log.floats[uint32(log.floatCount)]=n; log.floatCount+=1;}
    type Point = {x:int32,y:int32};
    type Line = {from:Point,to:Point,name:string};
    type Choice = int32 | string | null;
    function choice(c:Choice):int32 { if(is<int32>(c)) return c; return c===null?1:2; }
    const known:int32[5]=[4,-1,9,0,2147483647];
    function fill():int32[40] {let row=new int32[40](); row[3]=5; row[11]=-8; return move(row);}
    const zeros=fill();
    const shape:Line={from:{x:1,y:2},to:{x:3,y:4},name:"shape"};
    @reference class Node { value:int32; constructor(n:int32){this.value=n;} }
    interface Seen { read(n:int32):int32; }
    class Owner implements Seen {
        number:int32;
        constructor(n:int32){this.number=n;}
        read(n:int32):int32 {return this.number*3+n;}
        @drop end(this:mut<Owner>):void {this.number=0;}
    }
    type Pair={first:Owner,second:Owner};
    function consume(it:owned<Owner>, n:int32):int32 { return wrappingAdd(it.number,n); }
    class Reporter {
        destination:mut<int32>; n:int32;
        constructor(d:mut<int32>, n:int32) {this.destination=d;this.n=n;}
        @drop end(this:mut<Reporter>):void {this.destination=this.n;}
    }
    class Holder {
        seen:borrow<Point,p>; count:borrow<int32,n>;
        constructor(p:Point, n:int32){this.seen=p;this.count=n;}
    }
    interface Edit { change(this:mut<this>,by:int32):void; }
    class PointRef implements Edit {
        at:mut<Point>;
        constructor(p:mut<Point>){this.at=p;}
        change(this:mut<PointRef>,by:int32):void {this.at.y+=by*7;}
    }
    function change(e:mut<Edit>,n:int32):void {e.change(n);}
    function at(a:mut<int32[5]>,index:uint32):mut<int32,a> {return a[index];}
    function inspect(p:Point, n:int32):int32 {return wrappingAdd(wrappingAdd(p.x,p.y),n);}
    function same(x:Node,y:Node):boolean {return x===y;}
`;

const operations = [
    "arithmetic",
    "update",
    "single",
    "conversion",
    "comparison",
    "objects",
    "loan",
    "elements",
    "union",
    "constants",
    "texts",
    "identity",
    "lending",
    "closures",
    "views",
    "calls",
    "consumed",
    "owned",
    "raises",
    "release",
];

class Mixed extends Writer {
    constructor(seed, index, used) {
        super(seed, "ordinary");
        this.index = index;
        this.used = used;
    }

    one(list) {
        return list[this.pick(list.length)];
    }
    count(name) {
        this.used.set(name, (this.used.get(name) ?? 0) + 1);
    }
    number(type) {
        if (floats.includes(type)) {
            const f = this.one([
                "0.0",
                "-0.0",
                "1.0",
                "-1.5",
                "0.1",
                "3e9",
                type === "float32" ? "1e37" : "1e300",
                "0.0/0.0",
                "1.0/0.0",
            ]);
            return type + "(" + f + ")";
        }
        const signed = !type.startsWith("u"),
            max = (1n << BigInt(width(type) - Number(signed))) - 1n;
        return String(this.one([0n, 1n, 2n, 3n, 7n, max, max - 1n, signed ? -1n : 5n, signed ? -max - 1n : 6n, 100n]));
    }

    operand(type) {
        return type === "int32" ? this.one(["p.x", "line.to.y", "a.value", "vint32", ...bits]) : variable(type);
    }

    // Each argument is a bit, including in calls from another body. The ordinary
    // calculation is in [-2,2]. Only its sum with the full-width sample may overflow.
    initial() {
        const fields = numbers.map(t => "let " + variable(t) + ":" + t + "=" + this.number(t) + ";");
        return (
            fields.join("\n") +
            `
            const delta:int32=(i+j)*(k-l);
            note(log,wrappingAdd(vint32,-delta));
            let p:Point={x:i,y:j}; let line=shape.clone(); let word:string="雪";
            let small=comptime(known); let large=comptime(zeros); let chosen:Choice=null;
            let a=new Node(l); let b=new Node(k); let truth:boolean=i===j;
        `
        );
    }

    dump() {
        const longs = integers.slice(1).map(type => "long(log,uint64(" + variable(type) + "));");
        return (
            longs.join("") +
            `
            note(log,vint32); real(log,vfloat64); real(log,float64(vfloat32));
            note(log,truth?-5:-6);note(log,p.x);note(log,p.y);
            note(log,line.from.y);note(log,line.to.x);note(log,a.value);
            note(log,small[0]);note(log,small[3]);note(log,large[0]);note(log,large[3]);
        `
        );
    }

    note() {
        const n = ++this.tick;
        return { source: this.pick(4) ? "note(log," + n + ");" : this.dump() };
    }

    check(wait, available) {
        const op = this.one(operations);
        this.count(op);
        return { source: "{" + this[op](available) + "}" };
    }

    leave(kind) {
        return kind === "return" ? { source: this.dump() + "return vint32;" } : super.leave(kind);
    }

    arithmetic() {
        const type = this.one(numbers),
            whole = integers.includes(type),
            left = variable(type);
        const op = this.one(["+", "-", "*", "/", "%", ...(whole ? ["&", "|", "^", "<<", ">>"] : [])]);
        const right = op.length === 2 ? "vuint32" : "right";
        // Division and remainder have defined results even at signed minimum
        // divided by -1, and both have a defined fault for a zero divisor.
        const value =
            whole && wrapping[op] ? wrapping[op] + "(" + left + "," + right + ")" : left + " " + op + " " + right;
        return "const right:" + type + "=" + this.number(type) + ";" + left + "=" + value + ";";
    }

    update() {
        const to = this.one(["a.value", "p.x", "line.from.x", "small[2]", "large[3]"]);
        const operation = wrapping[this.one(["+", "-", "*"])];
        return "let slot:mut<int32>=" + to + "; slot=" + operation + "(slot,vint32);";
    }

    single() {
        const type = this.one(numbers),
            name = variable(type);
        const op = this.one(floats.includes(type) ? ["+", "-"] : ["+", "-", "~"]);
        const value = op === "-" && integers.includes(type) ? "wrappingNegate(" + name + ")" : op + name;
        return name + "=" + value + ";";
    }

    conversion() {
        const to = this.one(numbers),
            from = this.one(numbers),
            value = to + "(" + this.operand(from) + ")";
        return variable(to) + "=" + value + ";";
    }

    comparison() {
        const type = this.one(numbers),
            op = this.one(["===", "!==", "<", "<=", ">", ">="]);
        if (!this.pick(5)) {
            return "truth=!truth;";
        }
        return "const right:" + type + "=" + this.number(type) + ";truth=" + this.operand(type) + op + "right;";
    }

    objects() {
        return "p=line.from.clone(); line.from.x+=1; line.to=p.clone(); note(log,p.x);";
    }
    loan() {
        return "let v:mut<int32>=at(small,vuint32%5); v=wrappingAdd(v,vint32); note(log,v);";
    }
    elements() {
        const [array, length] = this.one([
            ["small", 5],
            ["large", 40],
        ]);
        const i = this.pick(3) ? String(this.pick(length)) : "vuint32";
        const place = array + "[index]";
        return "const index:uint32=" + i + ";" + place + "=wrappingAdd(" + place + ",j); note(log," + place + ");";
    }
    union() {
        return "chosen=" + this.one(["i", "word", "null"]) + "; note(log,choice(chosen));";
    }
    constants() {
        return "small=comptime(known); large=comptime(zeros); line=shape.clone(); note(log,large[11]);";
    }
    texts() {
        return 'word=word+"ß";truth=word==="雪ß";note(log,truth?1:2);';
    }
    identity() {
        return "truth=same(a," + this.one(["a", "b"]) + ");note(log,truth?7:8);";
    }
    lending() {
        return "const h=new Holder(p,small[0]); note(log,inspect(h.seen,h.count));";
    }
    closures() {
        const op = this.one(["+", "-", "*"]);
        return (
            "let act=(n:int32):int32=>{vint32=" +
            wrapping[op] +
            "(vint32,n)" +
            ";note(log,vint32);return vint32;};act(i);act(j);"
        );
    }
    views() {
        return "{let e:Edit=new PointRef(p);change(e,i);}note(log,p.y);";
    }
    calls() {
        if (this.index < 2) {
            return "note(log,inspect(p,k));";
        }
        return "vint32=body" + this.pick(2) + "(log,l,k,j,i);";
    }
    raises() {
        return "if(" + this.one(bits) + '===1)throw new Error("raised");';
    }
    consumed(available) {
        const owner = available.find(v => v.type === "Owner");
        if (!owner) {
            return "vint32=consume(new Owner(i),vint32);";
        }
        available.splice(available.indexOf(owner), 1);
        return "vint32=consume(move(" + owner.name + "),vint32);";
    }
    owned(available) {
        if (!available.length) {
            return this.release();
        }
        const { type, name } = this.one(available);
        const use = { Owner: ".number", Pair: ".first.number", Two: "[0].number", Seen: ".read(i)", Action: "(j)" };
        if (type === "Maybe") {
            return "if(" + name + "!==null)note(log," + name + ".number);";
        }
        return "note(log," + name + use[type] + ");";
    }
    release() {
        return (
            "let mark:int32=0;try{const r=new Reporter(mark," +
            ++this.tick +
            ");const result:int32=1/(i>0?0:1);}finally{note(log,mark);}"
        );
    }
    acquire(name) {
        const type = this.one(["Owner", "Owner", "Pair", "Maybe", "Two", "Seen", "Action"]);
        this.count("own " + type);
        const make = () => "new Owner(" + (300 + ++this.tick) + ")";
        let source;
        if (type === "Owner" || type === "Seen") {
            source = make();
        }
        if (type === "Pair") {
            source = "{first:" + make() + ",second:" + make() + "}";
        }
        if (type === "Two") {
            source = "[" + make() + "," + make() + "]";
        }
        if (type === "Maybe") {
            source = this.pick(3) ? make() : "null";
        }
        const holder = "owner" + this.tick;
        const prefix = type === "Action" ? "const " + holder + "=" + make() + ";" : "";
        if (type === "Action") {
            source = "move((by:int32):int32=>" + holder + ".number+by)";
        }
        return { name, type, source: prefix + "let " + name + ":" + type + "=" + source + ";" };
    }

    write() {
        const params = bits.map(bit => bit + ":int32").join(",");
        const init = this.initial();
        const statements = [...this.block(3, false, []), ...this.block(2, false, [])];
        return (
            "function body" +
            this.index +
            "(log:mut<Log>," +
            params +
            "):int32 {" +
            init +
            text(statements) +
            this.dump() +
            "return vint32;}"
        );
    }
}

export function write(seed, used) {
    const bodies = [common, "type Two=Owner[2]; type Maybe=Owner|null; type Action=(by:int32)=>int32;"];
    for (let index = 0; index < 6; index++) {
        bodies.push(new Mixed(seed * 10 + index, index, used).write());
        for (let choice = 0; choice < 16; choice++) {
            for (const guarded of [true, false]) {
                const name = "run" + index + "_" + choice + (guarded ? "" : "_raw");
                const args = bits.map((_, bit) => (choice >> bit) & 1);
                const call = "const n=body" + index + "(log," + args + ");note(log,n);";
                bodies.push(
                    "export function " +
                        name +
                        "():Log{let log=new Log();" +
                        (guarded ? "try{" + call + "}catch{log.stop=1;}" : call) +
                        "return move(log);}",
                );
            }
        }
    }
    return bodies.join("\n");
}
