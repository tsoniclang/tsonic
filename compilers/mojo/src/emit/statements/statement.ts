import { needsFrame } from "../../selection/frames.js";
import { finishStep } from "../suspension/resume.js";
import { is,type uint32 } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { runtimeFirstpart,runtimeSecondpart,runtimeCheckindex } from "../../runtime/catalog.js";
import type { Block } from "../../tree/block.js";
import { Subscript } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual,operatorIsNot,operatorNot } from "../../tree/operator.js";
import { Assign,Evaluate as Discard,If,While,Raise,Return,Variable,Handler,Protect,jumpBreak,jumpContinue } from "../../tree/statement.js";
import { runtimeCall2,runtimeCall3 } from "../adapters/apply.js";
import { enterScope,finishScope } from "../cleanup/entries.js";
import { required,writeUse } from "../expressions/expression.js";
import { save,projectField } from "../expressions/places.js";
import { eventAt } from "../frame/events.js";
import { integer,binary,unary,truth } from "../frame/expression.js";
import { offer } from "../suspension/resume.js";
import { arithmetic } from "../values/number.js";
import { checkAt,complete,leaving } from "./exits.js";
import { request } from "./iteration.js";
import { replace } from "./stores.js";
import {
    Sequence,
    Evaluate,
    Declare,
    Destructure,
    PatternCheck,
    Store,
    Update,
    Split,
    Branch,
    Choose,
    Loop,
    Traversal,
    Protected,
    ReturnValue,
    ThrowValue,
    BreakLoop,
    ContinueLoop,
    CloseBody,
    Offer,
} from "@core/bodies/statements";
import type { StatementRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";

export function writeStatement(frame: mut<Frame>, id: StatementRef): void {
    const node=frame.body.statement(id).kind;
if(is<Sequence>(node)){return writeSequence(frame,id,node);}
if(is<Evaluate<Use>>(node)){return writeEvaluate(frame,id,node);}
if(is<Declare<Use>>(node)){return writeDeclare(frame,id,node);}
if(is<Destructure<Use>>(node)){return writeDestructure(frame,id,node);}
if(is<PatternCheck<Use>>(node)){return writePatternCheck(frame,id,node);}
if(is<Store<Use>>(node)){return writeStore(frame,id,node);}
if(is<Update<Use>>(node)){return writeUpdate(frame,id,node);}
if(is<Split<Use>>(node)){return writeSplit(frame,id,node);}
if(is<Branch<Use>>(node)){return writeBranch(frame,id,node);}
if(is<Choose<Use>>(node)){return writeChoose(frame,id,node);}
if(is<Loop<Use>>(node)){return writeLoop(frame,id,node);}
if(is<Traversal<Use, Suspension, ItemDelivery>>(node)){return writeTraversal(frame,id,node);}
if(is<Protected>(node)){return writeProtected(frame,id,node);}
if(is<ReturnValue<Use>>(node)){return writeReturnValue(frame,id,node);}
if(is<ThrowValue<Use>>(node)){return writeThrowValue(frame,id,node);}
if(is<BreakLoop>(node)){return writeBreakLoop(frame,id,node);}
if(is<ContinueLoop>(node)){return writeContinueLoop(frame,id,node);}
if(is<CloseBody>(node)){return writeCloseBody(frame,id,node);}
return writeOffer(frame,id,node);
}

function writeSequence(frame: mut<Frame>, id: StatementRef, node: Sequence): void {
    const region=rowAt(frame.cleanup.regions,node.scope.position);
enterScope(frame,region);
complete(frame,node.enter);
for(let i:uint32=0;i<rowCount(node.children);i+=1){writeStatement(frame,rowAt(node.children,i));}
complete(frame,node.fallthrough);
finishScope(frame,region);
}

function writeEvaluate(frame: mut<Frame>, id: StatementRef, node: Evaluate<Use>): void {
    const value=writeUse(frame,node.value);
if(value!==null){frame.statement(new Discard(value,false));}
complete(frame,node.value.handoff);
}

function writeDeclare(frame: mut<Frame>, id: StatementRef, node: Declare<Use>): void {
    const initial=node.initial;
if(initial===null){
 const home=rowAt(frame.storage,node.binding.position);
 if(home.type!==null && home.field===null){
 const name=frame.name(node.binding);
 frame.statement(new Variable(name,home.type,null));
 }
}else{
 const value=required(frame,initial);
 save(frame,node.binding,value);
 complete(frame,initial.handoff);
}
complete(frame,node.complete);
}

function writeDestructure(frame: mut<Frame>, id: StatementRef, node: Destructure<Use>): void {
    const value=required(frame,node.source);
const type=frame.body.expression(node.source.expression).type;
const base=frame.temporary(value,!node.source.mode.owned());
for(let i:uint32=0;i<rowCount(node.parts);i+=1){
 const part=rowAt(node.parts,i);
 const key=part.selector;
 const field=part.field;
 const position=field??i;
 const index=key===null?integer(frame.link.tree,position):required(frame,key);
 const binding=part.binding;
 if(binding!==null){
 let item=base;
 if(part.rest){
 item=runtimeCall2(frame.link,runtimeSecondpart,base,index);
 }else if(field!==null){
 item=projectField(frame,type,field,base);
 }else{
 item=frame.link.tree.expressions.add(new Subscript(base,index));
 }
 save(frame,binding,item);
 }
 complete(frame,part.acquire);
}
complete(frame,node.complete);
}

function writePatternCheck(frame: mut<Frame>, id: StatementRef, node: PatternCheck<Use>): void {
    const count=required(frame,node.limit);
const index=integer(frame.link.tree,node.index);
const event=eventAt(frame.body,node.check);
const site=frame.link.place(event.site);
const check=runtimeCall3(frame.link,runtimeCheckindex,index,count,site);
frame.statement(new Discard(check,true));
complete(frame,node.check);
}

function writeStore(frame: mut<Frame>, id: StatementRef, node: Store<Use>): void {
    const place=required(frame,node.place);
const condition=node.condition;
if(condition===null){
 const value=required(frame,node.value);
 replace(frame,node.replace,place,value,node.install);
 return;
}
const old=frame.temporary(place,true);
complete(frame,condition.old);
let test=old;
if(condition.presence){
 const none=frame.link.tree.expressions.add(absent);
 test=binary(frame.link.tree,operatorIsNot,old,none);
}
if(!condition.when){test=unary(frame.link.tree,operatorNot,test);}
complete(frame,condition.decision);
frame.begin();
const value=required(frame,node.value);
replace(frame,node.replace,old,value,node.install);
const body=frame.end();
frame.statement(new If(test,body,null));
}

function writeUpdate(frame: mut<Frame>, id: StatementRef, node: Update<Use>): void {
    const place=required(frame,node.place);
const target=frame.temporary(place,true);
const left=frame.temporary(target,false);
complete(frame,node.old);
const right=required(frame,node.right);
const site=frame.link.place(eventAt(frame.body,node.compute).site);
const computed=arithmetic(frame.link,node.operation,left,right,site);
const value=frame.temporary(computed,false);
complete(frame,node.compute);
replace(frame,node.replace,target,value,node.install);
}

function writeSplit(frame: mut<Frame>, id: StatementRef, node: Split<Use>): void {
    const source=required(frame,node.source);
const base=frame.temporary(source,true);
const at=required(frame,node.at);
const point=frame.temporary(at,false);
checkAt(frame,node.begin);
const left=runtimeCall2(frame.link,runtimeFirstpart,base,point);
save(frame,node.left,left);
const right=runtimeCall2(frame.link,runtimeSecondpart,base,point);
save(frame,node.right,right);
complete(frame,node.end);
}

function writeBranch(frame: mut<Frame>, id: StatementRef, node: Branch<Use>): void {
    const test=required(frame,node.test);
const yes=inside(frame,node.yes);
const other=node.no;
const no=other===null?null:inside(frame,other);
frame.statement(new If(test,yes,no));
}

function writeChoose(frame: mut<Frame>, id: StatementRef, node: Choose<Use>): void {
    const value=required(frame,node.subject);
const subject=frame.temporary(value,!node.subject.mode.owned());
const initial=truth(frame.link.tree,false);
const matched=frame.temporary(initial,false);
for(let i:uint32=0;i<rowCount(node.arms);i+=1){
 const arm=rowAt(node.arms,i);
 const available=unary(frame.link.tree,operatorNot,matched);
 frame.begin();
 const empty=truth(frame.link.tree,rowCount(arm.keys)===0);
 const found=frame.temporary(empty,false);
 for(let k:uint32=0;k<rowCount(arm.keys);k+=1){
 const checking=unary(frame.link.tree,operatorNot,found);
 frame.begin();
 const key=required(frame,rowAt(arm.keys,k));
 const equal=binary(frame.link.tree,operatorEqual,subject,key);
 frame.statement(new Assign(found,equal));
 const compare=frame.end();
 frame.statement(new If(checking,compare,null));
 }
 const check=arm.guard;
 if(check!==null){
 frame.begin();
 const answer=required(frame,check);
 frame.statement(new Assign(found,answer));
 const guard=frame.end();
 frame.statement(new If(found,guard,null));
 }
 frame.begin();
 const selected=truth(frame.link.tree,true);
 frame.statement(new Assign(matched,selected));
 writeStatement(frame,arm.body);
 const code=frame.end();
 frame.statement(new If(found,code,null));
 const probe=frame.end();
 frame.statement(new If(available,probe,null));
}
const miss=node.miss;
if(miss!==null){
 const otherwise=unary(frame.link.tree,operatorNot,matched);
 const code=inside(frame,miss);
 frame.statement(new If(otherwise,code,null));
}
}

function writeLoop(frame: mut<Frame>, id: StatementRef, node: Loop<Use>): void {
    const initial=node.initial;
if(initial!==null){writeStatement(frame,initial);}
const step=node.step;
const test=node.test;
const post=node.testAfterBody;
if(step===null&&!post){
 frame.begin();
 if(test!==null){testLoop(frame,test);}
 writeStatement(frame,node.body);
 complete(frame,node.onContinue);
 const body=frame.end();
 frame.statement(new While(null,body));
}else{
 const start=truth(frame.link.tree,true);
 const first=frame.temporary(start,false);
 frame.begin();
 const again=unary(frame.link.tree,operatorNot,first);
 frame.begin();
 complete(frame,node.onContinue);
 if(step!==null){writeStatement(frame,step);}
 if(post&&test!==null){testLoop(frame,test);}
 const next=frame.end();
 frame.statement(new If(again,next,null));
 const clear=truth(frame.link.tree,false);
 frame.statement(new Assign(first,clear));
 if(!post&&test!==null){testLoop(frame,test);}
 writeStatement(frame,node.body);
 const body=frame.end();
 frame.statement(new While(null,body));
}
complete(frame,node.onBreak);
}

function writeTraversal(frame: mut<Frame>, id: StatementRef, node: Traversal<Use, Suspension, ItemDelivery>): void {
    const source=required(frame,node.source);
request(frame,node,source);
}

function writeProtected(frame: mut<Frame>, id: StatementRef, node: Protected): void {
    const code=inside(frame,node.body);
const choice=node.handler;
let handler:Handler|null=null;
if(choice!==null){
 const error=choice.error;
 const name=error===null?null:frame.name(error);
 const body=inside(frame,choice.body);
 handler=new Handler(name,body);
}
const finalizer=node.finalizer;
const final=finalizer===null?null:inside(frame,finalizer);
frame.statement(new Protect(code,handler,final));
complete(frame,node.after);
}

function writeReturnValue(frame: mut<Frame>, id: StatementRef, node: ReturnValue<Use>): void {
    const result=node.value;
const value=result===null?null:required(frame,result);
if(!leaving(frame,id,value)){if(needsFrame(frame.body)){finishStep(frame,value);}else{frame.statement(new Return(value));}}
}

function writeThrowValue(frame: mut<Frame>, id: StatementRef, node: ThrowValue<Use>): void {
    const failure=required(frame,node.error);
if(!leaving(frame,id,failure)){frame.statement(new Raise(failure));}
}

function writeBreakLoop(frame: mut<Frame>, id: StatementRef, node: BreakLoop): void {
    if(!leaving(frame,id,null)){frame.statement(jumpBreak);}
}

function writeContinueLoop(frame: mut<Frame>, id: StatementRef, node: ContinueLoop): void {
    if(!leaving(frame,id,null)){frame.statement(jumpContinue);}
}

function writeCloseBody(frame: mut<Frame>, id: StatementRef, node: CloseBody): void {
    if(!leaving(frame,id,null)){if(needsFrame(frame.body)){finishStep(frame,null);}else{frame.statement(new Return(null));}}
}

function writeOffer(frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    const item=required(frame,node.value);
complete(frame,node.transfer);
offer(frame,node.waiting,item,node.delegated);
}

function inside(frame:mut<Frame>,id:StatementRef):Block{
 frame.begin();
 writeStatement(frame,id);
 return frame.end();
}
function testLoop(frame:mut<Frame>,test:Use):void{
 const value=required(frame,test);
 const stop=unary(frame.link.tree,operatorNot,value);
 frame.begin();
 frame.statement(jumpBreak);
 const leave=frame.end();
 frame.statement(new If(stop,leave,null));
}
