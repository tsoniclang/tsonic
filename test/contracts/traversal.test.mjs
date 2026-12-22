import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
    Accepted, Rejected, Limited, Invalid, ExternalModule, ExternalOperation, ExternalParameter, EvaluationLimits,
    ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject, checkSource,
} from "../reader/client.mjs";

const root = new ModuleKey("reader","main.ts");
const foreign = new ModuleKey("reader","math.ts");
const declaration = "export declare function double(x:int32):int32;";
const main = `
    import { double } from "./math.js";
    interface Shape { area():int32; }
    class Tile implements Shape { area():int32 { return 2; } }
    class Marker { @drop stop(this:mut<Marker>):void {} }
    class Action { @finish run(this:owned<Action>):void {} }
    function measure<T extends Shape>(x:T):int32 { return x.area(); }
    function apply<T extends Shape>(x:T):int32 { return measure(x); }
    function read(x:Shape):int32 { return x.area(); }
    function call(f:()=>int32):int32 { return f(); }
    function choose(a:mut<int32>, b:mut<int32>, flag:boolean):mut<int32,a|b> {
        if (flag) return a;
        return b;
    }
    function edit(x:mut<int32>):void { x+=1; }
    export function main():void {
        const marker = new Marker();
        const action = new Action();
        move(action).run();
        let a = apply(new Tile());
        let b = read(new Tile());
        edit(choose(a,b,true));
        try { double(call(() => 2)); } finally { const inner = new Marker(); }
    }
`;

function compile(text = main, work = 500000000, duplicate = false) {
    const parameter = new ExternalParameter("None","None",false,"Never","None",null);
    const op = new ExternalOperation(0,[parameter],"MayFail","Independent",false,null);
    const external = new ExternalModule(foreign,"math-v1",declaration,[op]);
    const files = [new SourceInput(root,"main.ts","main.ts",Buffer.from(text)),
        new SourceInput(foreign,"math.ts","math.ts",Buffer.from(declaration),external)];
    if (duplicate) files.push(files[0]);
    const limits=new ProjectLimits(100,64000000,4000000,200,512,work,100000,
        new EvaluationLimits(10000000,256,33554432));
    return checkSource(new SourceProject(ProjectRoot.application(root),files,[],limits,true));
}

// Reverse the reads themselves, then put the answers back in ordinal order.
function scan(program, reverse) {
    const endpoints=new Set();
    const map = (count, read) => {
        const rows=new Array(count);
        for (let i=0;i<count;i++) {
            const index=reverse ? count-1-i : i;
            rows[index]=read(index);
        }
        return rows;
    };
    const each = (range, read) => map(range.count(), i=>read(range.at(i)));
    const signature = ref => {
        const type=program.type(ref).value();
        const origins=map(type.originCount(), i=>[
            type.originParameter(i), type.originShape(i), type.originAccess(i),
            type.originCarried(i), type.originInputDepth(i),
            map(type.originFieldCount(i), j=>program.declaration(type.originField(i,j)).value().name()),
        ]);
        return [type.resultAccess(),program.type(type.resultType()).value().kind(),origins];
    };
    let exits=0, cleanup=0, uses=0, completion=0;
    const modules=each(program.modules(), mod=>{
        const unit=program.source(mod).value();
        const start=ref=>unit.node(ref).value().span().start();
        const nodes=each(unit.nodes(), node=>{
            const rows=each(program.contexts(node).value(), context=>{
                const use=program.use(node,context).value();
                assert.ok(use.node().same(node) && use.context().same(context));
                uses++;
                const kind=use.kind();
                const row=[kind,use.requiresIndependentStorage()];
                const release=use.releaseKind();
                if (release !== null) {
                    completion++;
                    row.push(release,use.releaseRole(),start(use.releaseRegion()),program.type(use.releaseStorage()).value().kind());
                }
                if (["SourceCall","ValueCall","ExternalCall","MethodCall"].includes(kind)) {
                    const endpoint=use.endpoint();
                    endpoints.add(endpoint);
                    row.push(endpoint,signature(use.callableType()),map(use.argumentCount(),i=>[use.argumentAccess(i),start(use.argumentAt(i))]));
                    if (endpoint==="SourceEndpoint") row.push(program.entry(use.entry()).value().name());
                    if (endpoint==="ExternalEndpoint") row.push(program.declaration(use.declaration()).value().external().revision());
                }
                if (kind==="Block") {
                    const scope=use.scope();
                    const range=program.exits(scope,context).value();
                    exits+=range.count();
                    cleanup+=range.cleanupCount();
                    row.push(each(range,exit=>{
                        assert.ok(exit.scope().same(scope) && exit.context().same(context));
                        return [exit.kind(),start(exit.source()),start(exit.block())];
                    }),map(range.cleanupCount(), i=>[range.cleanupKind(i),start(range.cleanupSource(i))]));
                }
                return row;
            });
            return [start(node),rows];
        });
        return [unit.key().module(),nodes];
    });
    const declarations=each(program.declarations(),ref=>{
        const d=program.declaration(ref).value();
        const unit=program.source(d.module()).value();
        return [unit.key().module(),unit.node(d.definition()).value().span().start(),d.exported(),d.name()];
    });
    const entries=each(program.entries(),ref=>{
        const entry=program.entry(ref).value();
        assert.ok(program.use(entry.body(),entry.context()).ok());
        return [entry.name(),signature(entry.callableType()),map(entry.typeArgumentCount(),
            i=>program.type(entry.typeArgument(i)).value().kind())];
    });
    return {modules,declarations,entries,endpoints:[...endpoints].sort(),uses,completion,exits,cleanup};
}

test("the public client reads all six endpoint families, mappings, cleanup and exits in both orders", () => {
    const outcome=compile();
    assert.equal(outcome.kind(), Accepted);
    const program=outcome.program();
    const first=scan(program,false);
    const second=scan(program,true);
    // Ordered F01 observations of the frozen host at 6d8543d72. Both
    // traversal orders and the linked reader must preserve all 9,239 bytes.
    const hash=createHash("sha256").update(JSON.stringify(first)).digest("hex");
    assert.equal(hash,"99301a60508af2af4fa783c4711be07932c4aef22a11bc46cd3e22c1217aabdd");
    assert.equal(JSON.stringify(second)===JSON.stringify(first),true);
    assert.deepEqual(first.endpoints,["CallableValueEndpoint","ExternalEndpoint","InterfaceEndpoint",
        "RequirementEndpoint","SourceEndpoint","TemplateEndpoint"]);
    assert.equal(first.modules.length,2);
    assert.ok(first.uses>100 && first.exits>0 && first.completion>=3 && first.cleanup>=2);
    assert.deepEqual(first.entries.find(([name])=>name==="choose")[1][2].map(row=>row[0]),[0,1]);
    const other=compile().program();
    assert.equal(other.entry(program.root().entry()).issue().code(),"REF02");
    assert.equal(program.type(program.root().entry()).ok(),false);
    const fn=program.entry(program.root().entry()).value();
    const elsewhere=other.entry(other.root().entry()).value();
    assert.equal(program.use(fn.body(),elsewhere.context()).issue().code(),"REF02");
});

test("each public outcome grants exactly its own payload", () => {
    for (const [kind,result,active] of [
        [Accepted,compile(),"program"], [Rejected,compile(main.replace("return a;","return false;")),"diagnostics"],
        [Limited,compile(main,1),"limit"], [Invalid,compile(main,500000000,true),"inputIssues"],
    ]) {
        assert.equal(result.kind(),kind);
        for(const access of ["program","diagnostics","limit","inputIssues"]) {
            if (access===active) assert.ok(result[access]());
            else assert.throws(()=>result[access]());
        }
    }
});
