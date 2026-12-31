import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient, inlineDeclarations } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/project.tsonic.ts", {
        roots: ["src/index.ts", "test/program/entry/externals.tsonic.ts"],
    });
});

function check(text, native) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 100);
    api.limitEvaluation(project, 10000, 128, 100000);
    if (native) {
        api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
        api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
        api.addModule(project, "app", "native.ts", Buffer.from(inlineDeclarations(native.text, native.named)));
    }
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    return api.checkSource(project);
}

function accepted(text, count, native) {
    const result = check(text, native);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly?.program);
    if (count !== null) {
        assert.equal(api.instanceCount(result.assembly?.program), count);
    }
    return result.assembly?.program;
}

test("the checked body publishes closed scalar and error actions with their own failure edges", () => {
    for (const [source, steps] of [
        ["(n:uint32):uint32{return char(n).code;}", "FromCode!CharCode"],
        ["(c:char):uint8{return c.code8;}", "Code8!"],
        ["(c:char):uint16{return c.code16;}", "Code16!"],
        ["(message:string):Error{return new Error(message);}", "Error"],
        ["():uint32{return char(1114111).code;}", ""],
    ]) {
        assert.equal(api.machineSteps(accepted("export function run" + source, null)), steps);
    }
});

test("checked list calls, slice rights and whole replacement reach the writer", () => {
    for (const [source, steps] of [
        [
            "(x:mut<int32[]>):uint32{x.push(1); x.reserve(2); x.resize(3, 2); x.swap(0,1); x.clear(); return x.len();}",
            "PushReserveResizeSwap!ClearLen",
        ],
        ["(x:mut<int32[]>):int32{x.insert(0, 7); return x.remove(0);}", "LenInsertRemove!"],
        ["(x:mut<int32[]>):int32|null{return x.pop();}", "Pop"],
        ["(x:int32[]):uint32{return x.slice(1,2).len();}", "Part!Len"],
        ["(x:mut<int32[]>):void{let y:mut<Slice<int32>>=x.slice(1); y.swap(0,1);}", "PartToChange!Swap!"],
        [
            "(x:mut<int32[]>):void{let [left,right]:mut<Slice<int32>>=x.split(x.len()/2);left[0]=right[0];}",
            "LenSplitLenLen",
        ],
        ["(x:int32[]):int32[]{return [...x, 3];}", "AppendPush"],
        ["():int32[]{let x:int32[]=[1];return [...move(x), 3];}", "AppendOwnedPush"],
        ["(x:int32[3]):uint32{return x.len();}", "Len"],
    ]) {
        assert.equal(api.machineSteps(accepted("export function run" + source, null)), steps, source);
    }
    const text =
        'import { replace } from "lang:storage"; export function run(x:mut<int32>):int32{return replace(x, 7);}';
    assert.equal(api.machineSteps(accepted(text, null)), "ReplaceValue");
});

test("removing never checks bounds without delivering a result, including after substitution", () => {
    for (const source of [
        "(to:mut<int32[]>, from:mut<never[]>):void{to.push(from.remove(0));}",
        "(from:mut<never[]>):never{from.remove(0);}",
    ]) {
        assert.equal(api.machineSteps(accepted("export function run" + source, null)), "Remove!");
    }
    accepted(
        `
        function take<T>(items:mut<T[]>):T{return items.remove(0);}
        export function run():string{
            let items:never[]=[];
            try { take<never>(items); }
            catch(e){ return e.message; }
        }`,
        null,
    );
    assert.equal(api.machineSteps(accepted("export function run(a:mut<never[]>):null{return a.pop();}", null)), "Pop");
});

const carriers = `
    import { Block, allocate as reserve, capacity, put, read, edit, take, end, transfer, slide, free, replace } from "lang:storage";
    import { UnsafeCell, enclose, exclusive, inspect, access, open } from "lang:cell";
    import { unsafe } from "lang:unsafe";
`;

test("storage and cell declarations lower to closed actions in operand order", () => {
    for (const [source, steps] of [
        [
            "():uint32{const b=reserve<int32>(0);const n=capacity(b);unsafe(()=>free(move(b)));return n;}",
            "AllocateCapacityFree",
        ],
        ["(b:mut<Block<int32>>):int32{unsafe(()=>put(b,0,4)); return unsafe(()=>take(b,0));}", "PutTake"],
        ["(b:mut<Block<int32>>):void{unsafe(()=>end(b,0));}", "End"],
        [
            "(a:mut<Block<int32>>,b:mut<Block<int32>>):void{unsafe(()=>transfer(a,0,b,1,2)); unsafe(()=>slide(a,1,0,2));}",
            "TransferSlide",
        ],
        [
            "(b:mut<Block<int32>>):int32{const n=replace(unsafe(()=>edit(b,0)),7);return n+unsafe(()=>read(b,0));}",
            "EditReplaceValueRead",
        ],
        [
            "(c:UnsafeCell<int32>):int32{const n=replace(unsafe(()=>access(c)),3);return n+unsafe(()=>inspect(c));}",
            "AccessReplaceValueInspect",
        ],
        [
            "():int32{let c=enclose<int32>(3); replace(exclusive(c),8);return open(move(c));}",
            "EncloseExclusiveReplaceValueOpen",
        ],
    ]) {
        assert.equal(api.machineSteps(accepted(carriers + "export function run" + source, null)), steps, source);
    }
});

test("storage checks the raw gate, both block grants, element type, and loan duration", () => {
    for (const [source, code] of [
        ["(b:Block<int32>):int32{return read(b,0);}", "UNSAFE01"],
        ["(b:Block<int32>):uint32{return unsafe(()=>capacity(b));}", "UNSAFE02"],
        ["(c:UnsafeCell<int32>):mut<int32,c>{return access(c);}", "UNSAFE01"],
        ["(b:Block<int32>):int32{return unsafe(()=>take(b,0));}", "ACCESS01"],
        ["(a:mut<Block<int32>>,b:Block<int32>):void{unsafe(()=>transfer(a,0,b,0,1));}", "ACCESS01"],
        ["(b:mut<Block<int32>>):void{unsafe(()=>put(b,0,true));}", "CALL03"],
        [
            "(b:mut<Block<int32>>):int32{const x:borrow<int32>=unsafe(()=>read(b,0));unsafe(()=>end(b,0));return x;}",
            "LOAN",
        ],
        ["(c:UnsafeCell<int32>):int32{return exclusive(c);}", "ACCESS01"],
    ]) {
        const result = check(carriers + "export function run" + source);
        assert.equal(result.issue, null);
        assert.equal(result.limit, null);
        assert.equal(result.assembly, null, source);
        assert.ok(
            result.diagnostics.some(d => d.code.startsWith(code)),
            source + JSON.stringify(result.diagnostics),
        );
    }
});

test("evaluate overlap, transfer, end and cell replacement before opening", () => {
    accepted(
        carriers +
            `
        function run():int32 {
            let b:Block<int32>=reserve(3);
            let a=reserve<int32>(2);
            unsafe(()=>put(b,0,1));
            unsafe(()=>put(b,1,2));
            unsafe(()=>slide(b,1,0,2));
            unsafe(()=>transfer(a,0,b,1,2));
            unsafe(()=>free(move(b)));
            let c=enclose(unsafe(()=>take(a,0)));
            const old=replace(unsafe(()=>access(c)),unsafe(()=>read(a,1)));
            unsafe(()=>end(a,1));
            unsafe(()=>free(move(a)));
            if(old!==1)throw new Error("order");
            return open(move(c));
        }
        function check():boolean {if(run()!==2)throw new Error("value");return true;}
        const ok=check();
        export function answer():boolean{return ok;}
    `,
        null,
    );
});

test("a cell retains completion duties while raw insertion refuses them, also after substitution", () => {
    const prefix =
        carriers +
        `
        import {finish} from "lang:classes";
        class Job { @finish done(this:owned<Job>):void{} }
    `;
    accepted(
        prefix +
            `
        export function run():void{
            const cell=enclose(new Job());
            const job=open(move(cell));
            move(job).done();
        }
    `,
        null,
    );
    for (const source of [
        "export function run():void{const cell=enclose(new Job());}",
        "export function run(b:mut<Block<Job>>):void{unsafe(()=>put(b,0,new Job()));}",
        "function store<T>(b:mut<Block<T>>,v:owned<T>):void{unsafe(()=>put(b,0,move(v)));}" +
            "export function run(b:mut<Block<Job>>):void{store<Job>(b,new Job());}",
    ]) {
        const result = check(prefix + source);
        assert.equal(result.issue, null);
        assert.equal(result.limit, null);
        assert.equal(result.assembly, null, source);
        assert.ok(
            result.diagnostics.some(d => d.code === "FINISH02"),
            source + JSON.stringify(result.diagnostics),
        );
    }
});

test("superseded member spellings are absent on lists", () => {
    for (const body of ["xs.add(1);", "xs.exchange(0,1);", "const size=xs.count;"]) {
        const result = check("export function run(xs:mut<int32[]>):void{" + body + "}");
        assert.equal(result.issue, null);
        assert.equal(result.limit, null);
        assert.ok(result.diagnostics.length > 0 && result.assembly === null, body);
    }
});

test("list changes evaluate once and preserve the list on a failed swap", () => {
    accepted(
        `
        function run():int32 {
            let xs:int32[]=[10,20];
            xs.push(30);
            xs.insert(0, 5);
            xs.swap(0, 1);
            try { xs.swap(1, xs.len()); } catch (e) { return xs.remove(1); }
            return 0;
        }
        function check():boolean { if(run()!==5) throw new Error("contents"); return true; }
        const ok=check();
        export function answer():boolean { return ok; }
    `,
        null,
    );
});

function refused(text, code, marked, member) {
    const result = check(text);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    const start = text.lastIndexOf(marked);
    assert.ok(start >= 0);
    assert.deepEqual(
        result.diagnostics.map(d => [d.code, d.site.start, d.site.end]),
        [[code, start, start + marked.length]],
    );
    assert.equal(result.assembly, null);
    if (member) {
        const row = result.diagnostics[0];
        assert.equal(row.actualSource ?? row.reason, member);
        assert.ok(row.related.length);
    }
}

test("each scalar supplies exactly its arithmetic interfaces", () => {
    const numbers = [
        "int8",
        "uint8",
        "int16",
        "uint16",
        "int32",
        "uint32",
        "int64",
        "uint64",
        "int128",
        "uint128",
        "float16",
        "bfloat16",
        "float32",
        "float64",
    ];
    for (const bound of ["Add", "Subtract", "Multiply", "Divide", "Remainder"]) {
        for (const type of [...numbers, "boolean", "string", "char"]) {
            const imports = type === "bfloat16" ? 'import { bfloat16 } from "lang:numbers";' : "";
            const source =
                imports +
                `
                import { ${bound} } from "lang:capabilities";
                function need<T extends ${bound}>(): void {}
                export function run(): void { need<${type}>(); }
            `;
            if (numbers.includes(type) || (type === "string" && bound === "Add")) {
                accepted(source, null);
            } else {
                refused(source, "BOUND01", type);
            }
        }
    }
});

test("a named text or boolean read requires a call on a value with that exact base", () => {
    for (const [base, value] of [
        ["string", "5"],
        ["boolean", "0"],
    ]) {
        const start = `export function run(): ${base} { return `;
        refused(start + `${base}(${value}); }`, "CALL03", value);
        refused(start + `${base}; }`, "BIND04", base);
        refused(start + `${base}.missing(); }`, "BIND04", base);
    }
});

test("a bare constructor keeps its input bound even when every position has a default", () => {
    const header = `
        import { typefn } from "lang:comptime";
        class Box<T extends int32 | string = int32> {}
        type Use<F extends typefn<[int32 | string]>> = F<string>;
    `;
    accepted(
        header +
            "export function run(): void { const x: Use<Box> = new Box<string>(); const y: Box = new Box<int32>(); }",
        null,
    );
    refused(
        header.replace("typefn<[int32 | string]>", "typefn<1>") + "type X = Use<Box>; export function run(): void {}",
        "KIND02",
        "Box",
    );
});

test("delayed application checks run when the written argument is ready", () => {
    const header = `
        import { base, comptime, where } from "lang:comptime";
        function even(n: uint32): boolean { return n % 2 === 0; }
        type Count<N extends comptime<uint32> & where<even, N>> = int32;
    `;
    const read = "export function run(): int32 { const a: Count<chosen> = 1; return a; }";
    const label = "Count<chosen>";
    for (const value of [4, 5]) {
        const direct = `const chosen: uint32 = ${value};`;
        const derived = `const first: uint32 = ${value - 1}; const chosen: uint32 = first + 1;`;
        for (const [source, native] of [
            [direct, undefined],
            [derived, undefined],
            ['import { chosen } from "./native.ts";', { text: "export " + direct, named: [] }],
        ]) {
            const text = header + source + read;
            if (value === 4) {
                accepted(text, null, native);
            } else {
                const result = check(text, native);
                assert.equal(result.issue, null);
                assert.equal(result.limit, null);
                assert.equal(result.assembly, null);
                assert.deepEqual(
                    result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end), d.reason]),
                    [["CONST03", label, "even(5) returned false"]],
                );
            }
        }
    }
});

test("a delayed static input keeps plain and named-base bounds on the other arguments", () => {
    const header = `
        import { base, comptime, where } from "lang:comptime";
        const chosen: uint32 = 4;
        function small(n: uint8): boolean { return n < 10; }
        function large(n: uint16): boolean { return n > 10; }
        type Small = uint8 & where<small, _>;
        type Large = uint16 & where<large, _>;
    `;
    for (const [bound, yes, no] of [
        ["int32 | string", "int32", "boolean"],
        ["base<uint8>", "Small", "Large"],
    ]) {
        const source = type =>
            header +
            `
            type Bound<N extends comptime<uint32>, T extends ${bound}> = int32;
            export function run(): int32 {const n: Bound<chosen, ${type}> = 7; return n;}
        `;
        accepted(source(yes), null);
        refused(source(no), "BOUND01", no);
    }
});

test("a bound sees the type formed from a delayed argument, including a named scalar", () => {
    const header = `
        import { base, comptime, where } from "lang:comptime";
        const chosen: uint32 = 4;
        function small(n: uint8, limit: uint32): boolean { return uint32(n) < limit; }
        function large(n: uint16, limit: uint32): boolean { return uint32(n) > limit; }
        type Small<N extends comptime<uint32>> = uint8 & where<small, _, N>;
        type Large<N extends comptime<uint32>> = uint16 & where<large, _, N>;
        type NumberOf<N extends comptime<uint32>> = int32;
        type FlagOf<N extends comptime<uint32>> = boolean;
    `;
    for (const [bound, yes, no] of [
        ["int32 | string", "NumberOf<chosen>", "FlagOf<chosen>"],
        ["base<uint8>", "Small<chosen>", "Large<chosen>"],
    ]) {
        const source = type =>
            header +
            `
            type Bound<T extends ${bound}> = int32;
            export function run(): int32 {
                const a: Bound<${yes}> = 3;
                const b: Bound<${type}> = 4;
                return a + b;
            }
        `;
        accepted(source(yes), null);
        refused(source(no), "BOUND01", no);
    }
});

test("evaluation checks both sides of the surrogate interval and the Unicode ceiling", () => {
    accepted(
        `
    function code(n:uint32):uint32 { return char(n).code; }
    function rejected(n:uint32):boolean {
        try { const c=char(n); } catch(e) { return true; }
        return false;
    }
    function check():boolean {
        if(code(0)!==0 || code(55295)!==55295 || code(57344)!==57344 || code(1114111)!==1114111) throw new Error("code");
        if(!rejected(55296) || !rejected(57343) || !rejected(1114112)) throw new Error("scalar");
        try { throw new Error("kept"); } catch(e) { return e.message==="kept"; }
    }
    const ok=check();
    export function a():boolean{return ok;}
  `,
        null,
    );
});

test("a known invalid scalar is refused at its operand", () => {
    for (const n of ["55296", "57343", "1114112"]) {
        refused(`export function a():char{return char(${n});}`, "TEXT01", n);
    }
    refused("export function a(n:int32):char{return char(n);}", "TEXT01", "n");
});

const family = `
    function pick(x: string): string { return x; }
    function pick(x: boolean): boolean { return x; }
`;
const generic = "function forward<K extends string | boolean>(x: K): K { return pick(x); }";

test("each instance calls just its own overload and preserves the member result", () => {
    accepted(family + generic + 'export function run(): string { return forward("x"); }', 3);
    accepted(family + generic + "export function run(): boolean { return forward(true); }", 3);
    accepted(family + generic + 'export function run(): boolean { const a = forward("x"); return forward(true); }', 5);
});

test("an ordinary open choice wins even when specialization would tie", () => {
    accepted(
        `
        function pick(x: int32): boolean { return true; }
        function pick<N extends int32 | float64>(x: N): string { return "open"; }
        function forward<K extends int32 | float64>(x: K): string { return pick(x); }
        export function run(): string { return forward<int32>(7); }
    `,
        3,
    );
});

test("nested aliases, repeated members and a smaller forwarded set", () => {
    accepted(
        family +
            `
        type Pair = boolean | string;
        type Keys = Pair | uint32 | string;
        function pick(x: uint32): uint32 { return x; }
        function wide<K extends Keys>(x: K): K { return pick(x); }
        function narrow<S extends Pair>(x: S): S { return wide<S>(x); }
        export function run(): string { return narrow("x"); }
    `,
        4,
    );
});

test("repeated occurrences use one member and independent parameters require the whole product", () => {
    const pairs = ["boolean", "string"].flatMap(a =>
        ["boolean", "string"].map(b => `function pair(x: ${a}, y: ${b}): ${a} { return x; }`),
    );
    const run = 'export function run(): string { return forward("x", true); }';
    const product =
        "function forward<A extends boolean|string, B extends string|boolean>(x:A,y:B):A{return pair(x,y);}";
    accepted(pairs.join("") + product + run, 3);
    const equal = pairs[0] + pairs[3];
    accepted(
        equal +
            "function forward<K extends boolean|string>(x:K):K{return pair(x,x);}" +
            'export function run(): string { return forward("x"); }',
        3,
    );
    refused(equal + product + run, "CALL03", "pair(x,y)", "A = boolean, B = string");
});

test("a single fixed declaration cannot silently omit a member even in an unused body", () => {
    refused(
        "function pick(x:boolean):boolean{return x;}" + generic + "export function run():void{}",
        "CALL03",
        "pick(x)",
        "K = string",
    );
});

test("a tie on the second member names its substitution", () => {
    refused(
        `
        function pick(x:boolean,y:boolean):boolean{return x;}
        function pick(x:string,y:boolean):string{return x;}
        function pick<T>(x:string,y:T):string{return x;}
        function forward<K extends boolean|string>(x:K):K{return pick(x,true);}
        export function run():void{}
    `,
        "CALL04",
        "pick(x,true)",
        "K = string",
    );
});

test("inferred and written arguments in a member trial agree", () => {
    for (const call of ["pick(x,x)", "pick<K>(x,x)"]) {
        accepted(
            `
            import type { Copy } from "lang:capabilities";
            function pick<T extends Copy>(x:string, y:T):T{return y;}
            function pick<T extends Copy>(x:boolean, y:T):T{return y;}
            function forward<K extends string|boolean>(x:K):K{return ${call};}
            export function run():boolean{return forward(true);}
        `,
            3,
        );
    }
});

test("a literal must fit every member and is stored with the selected width", () => {
    const source = `
        function pick(x:int8, other:int8):int8{return other;}
        function pick(x:uint16, other:uint16):uint16{return other;}
        function forward<K extends int8|uint16>(x:K):K{return pick(x,127);}
        export function run():uint16{return forward<uint16>(1);}
    `;
    accepted(source, 3);
    refused(source.replace("127", "128"), "CALL03", "pick(x,128)", "K = int8");
});

test("scalar alternatives exclude a stored union and a singleton requires equality", () => {
    refused(
        family + generic + "export function run(x:boolean|string):void{forward<boolean|string>(x);}",
        "BOUND01",
        "boolean|string",
    );
    for (const [declaration, bound, value] of [
        ["", "boolean", "true"],
        ["type One = int32 | int32; ", "One", "1"],
    ]) {
        const head = declaration + "function f<K extends " + bound + ">(x:K):void{} ";
        accepted(head + "export function run():void{f<" + bound + ">(" + value + ");}", 2);
        refused(head + 'export function run():void{f<string>("x");}', "BOUND01", "string");
    }
});

test("the same rule for an overloaded method keeps its receiver", () => {
    accepted(
        `
        class Writer {
            pick(x:string):string{return x;}
            pick(x:boolean):boolean{return x;}
        }
        function forward<K extends string|boolean>(w:Writer,x:K):K{return w.pick(x);}
        export function run(w:Writer):boolean{return forward(w,true);}
    `,
        3,
    );
});

test("a common suspension contract is preserved", () => {
    accepted(
        `
        async function write(x:string):Task<void>{}
        async function write(x:boolean):Task<void>{}
        function forward<K extends string|boolean>(x:K):Task<void>{return write(x);}
        export function run():Task<void>{return forward(true);}
    `,
        3,
    );
});

test("a nullable scalar column preserves the chosen parameter at both instances", () => {
    accepted(
        `function f(x: int32): int32 | null { return x; }
        function f(x: uint32): uint32 | null { return x; }
        function g<N extends int32 | uint32>(x: N): N | null { return f(x); }
        export function one(x: int32): int32 | null { return g(x); }
        export function two(x: uint32): uint32 | null { return g(x); }`,
        6,
    );
});

test("open result columns follow corresponding fields and type arguments", () => {
    accepted(
        `class Box<V> { value: V; constructor(x: owned<V>) { this.value = move(x); } }
        function pick(x: string): { found: Box<string>, other: string | null } { return { found: new Box<string>(x), other: null }; }
        function pick(x: boolean): { found: Box<boolean>, other: boolean | null } { return { found: new Box<boolean>(x), other: x }; }
        function get<N extends string | boolean>(x: N): { found: Box<N>, other: N | null } { return pick(x); }
        export function run(x: boolean): { found: Box<boolean>, other: boolean | null } { return get(x); }`,
        4,
    );
});

test("normalization can collapse a fixed arm and the selected parameter", () => {
    accepted(
        `function f(x: string): string | boolean { return x; }
        function f(x: boolean): boolean { return x; }
        function g<N extends string | boolean>(x: N): N | boolean { return f(x); }
        export function run(x: boolean): boolean { return g(x); }`,
        3,
    );
});

test("nested results cannot exchange the varying scalar or change the field name", () => {
    for (const result of ["{ value: string }", "{ other: boolean }"]) {
        const value = result.includes("other") ? "other: x" : 'value: "x"';
        refused(
            `function f(x: string): { value: boolean } { return { value: true }; }
            function f(x: boolean): ${result} { return { ${value} }; }
            function g<N extends string | boolean>(x: N): void { f(x); }
            export function run(): void {}`,
            "CALL03",
            "f(x)",
        );
    }
});

test("different result columns without an open result are refused at the call", () => {
    refused(
        `
        function pick(x:string):boolean{return true;}
        function pick(x:boolean):string{return "x";}
        function forward<K extends string|boolean>(x:K):void{pick(x);}
        export function run():void{}
    `,
        "CALL03",
        "pick(x)",
    );
});

test("the external identity of the selected declaration survives projection", () => {
    const types = ["string", "boolean"];
    const text = types.map(t => `export declare function write(x: ${t}): void;`).join("\n");
    const named = types.map(t => ({
        name: `write(${t})`,
        id: "write-" + t,
        facts: {
            fails: t === "boolean",
            thread: "any",
            requires: "nothing",
            reenters: false,
            inputs: [{ escapes: "no" }],
        },
    }));
    for (const type of types) {
        const program = accepted(
            `
            import { write } from "./native.js";
            function forward<K extends string|boolean>(x:K):void{write(x);}
            export function run(x:${type}):void{forward(x);}
        `,
            2,
            { text, named },
        );
        assert.equal(api.externalCount(program), 1);
        const start = inlineDeclarations(text, named).indexOf(`export declare function write(x: ${type})`);
        assert.equal(api.externalLink(program, 0), "source:app/native.ts#" + start);
    }
});
