import type { SourceSite } from "@program/rows/program";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector,zeros } from "@base/identity/uint32-vector";
import { StatementRef } from "@core/bodies/structure";
import type { ConstantId } from "@core/storage/constant";
import { move,is } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { concat,decimal } from "../../platform/format.js";
import { Binding } from "../../tree/binding.js";
import { type Expression,receiver } from "../../tree/expression.js";
import { Inferred,type MatchCase, Variable } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { reference,member,method0 } from "./expression.js";
import type { BindingRef, Point } from "@core/bodies/structure";
import type { borrow, mut, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Block } from "../../tree/block.js";
import type { Statement } from "../../tree/statement.js";
import type { Home } from "./bindings.js";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";

export class Frame {
    link: mut<Link, link>;
    readonly body: borrow<SelectedBody, body>;
    readonly storage: List<Home>;
    readonly cleanup: Cleanup;
    context: uint32;
private names:Uint32Vector;
private aliases:Uint32Vector;
private statements:IdList<Statement>;
private prefix:IdList<Statement>;
private starts:Uint32Vector;
private destinations:PairIndex;
private nodes:PairIndex;
private constants:PairIndex;
flags:PairIndex;
samples:PairIndex;
loop:ExpressionId|null;
environment:ExpressionId|null;
resumeAt:ExpressionId|null;
arms:IdList<MatchCase>;
site:SourceSite;
prepared:ExpressionId|null;
failure:ExpressionId|null;

name(this:mut<Frame>,id:BindingRef):Id<Binding>{
 const row=this.body.binding(id);
 const known=this.names.at(id.position);
 if(known!==0){return new Id<Binding>(known-1);}
 const name=this.link.tree.bindings.add(new Binding(row.name));
 this.names.replace(id.position,name.position+1);
 return name;
}
bind(this:mut<Frame>,id:BindingRef,value:ExpressionId):void{
 this.body.binding(id);
 this.aliases.replace(id.position,value.position+1);
}
home(this:mut<Frame>,id:BindingRef):ExpressionId{
 this.body.binding(id);
 const alias=this.aliases.at(id.position);
 if(alias!==0){return new Id<Expression>(alias-1);}
 const field=rowAt(this.storage,id.position).field;
 if(field!==null){
 const self=this.link.tree.expressions.add(receiver);
 return member(this.link.tree,self,fieldName(field));
 }
 const name=this.name(id);
 return reference(this.link.tree,name);
}
temporary(this:mut<Frame>,value:ExpressionId,loan:boolean):ExpressionId{
 const name=this.link.tree.bindings.add(new Binding(null));
 this.statement(new Inferred(name,value,loan));
 return reference(this.link.tree,name);
}
constantPlace(this:mut<Frame>,id:ConstantId,type:Id<Type>,value:ExpressionId):ExpressionId{
 const known=this.constants.lookup(id.position,0);
 if(known!==null){return new Id<Expression>(known);}
 const name=this.link.tree.bindings.add(new Binding(null));
 this.prefix.append(this.link.tree.addStatement(new Variable(name,type,value)));
 const result=reference(this.link.tree,name);
 this.constants.insert(id.position,0,result.position);
 return result;
}
    constructor(link: mut<Link>, body: SelectedBody, storage: owned<List<Home>>, cleanup: owned<Cleanup>) {
        this.link=link;
this.body=body;
this.storage=move(storage);
this.cleanup=move(cleanup);
this.context=0;
this.names=zeros(rowCount(body.bindings));
this.aliases=zeros(rowCount(body.bindings));
this.statements=new IdList<Statement>();
this.prefix=new IdList<Statement>();
this.starts=zeros(0);
this.destinations=new PairIndex();
this.nodes=new PairIndex();
this.constants=new PairIndex();
this.flags=new PairIndex();this.samples=new PairIndex();
this.loop=null;
this.environment=null;
this.resumeAt=null;
this.arms=new IdList<MatchCase>();
this.prepared=null;this.site=body.definition.site;
this.failure=null;
    }
    statement(this: mut<Frame>, value: owned<Statement>): void {
        this.statements.append(this.link.tree.addStatement(move(value)));
    }
    local(this: mut<Frame>, id: BindingRef): ExpressionId {
        const raw=this.home(id);
const row=this.body.binding(id);
const storage=rowAt(this.storage,id.position);
let value=raw;
if(storage.field!==null || row.storage.conditional){value=method0(this.link.tree,value,"at");}
if(row.storage.sharedCell){value=method0(this.link.tree,value,"at");}
return value;
    }
    destination(this: mut<Frame>, point: Point, context: uint32): uint32 {
        const tag:uint32=is<StatementRef>(point.node)?0:1;
const key=point.node.position*2+tag;
let phase=this.nodes.lookup(key,point.phase);
if(phase===null){phase=this.nodes.count();this.nodes.insert(key,point.phase,phase);}
const found=this.destinations.lookup(phase,context);
if(found!==null){return found;}
const label=this.destinations.count()+1;
this.destinations.insert(phase,context,label);
return label;
    }
    begin(this: mut<Frame>): void {
        this.starts.append(this.statements.count());
    }
    end(this: mut<Frame>): Block {
        const start=this.starts.pop();
let items=new IdList<Statement>();
if(this.starts.count()===0){
 for(let i:uint32=0;i<this.prefix.count();i+=1){items.append(this.prefix.at(i));}
}
for(let i=start;i<this.statements.count();i+=1){items.append(this.statements.at(i));}
this.statements.truncate(start);
return this.link.tree.block(items);
    }
}

export function fieldName(position:uint32):string{return concat("local_",decimal(position));}
