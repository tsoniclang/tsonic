import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Field,SharedField,Element,ArmValue,Initializer,AppendRange } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { InstanceKey,ClosureKey } from "@core/storage/key";
import { NumericDomain } from "@names/declarations/standard";
import { Error,is,move,type uint32 } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { Forward } from "@program/targets/control/bodies";
import { Lend } from "@program/targets/control/events";
import {kindArray,kindList,kindVoid} from "@types/domains/domains";
import type {TypeId} from "@types/rows/type-rows";
import {fieldAt,fieldName} from "../../layout/class.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { type Expression,Subscript } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { operatorNot,operatorIsNot } from "../../tree/operator.js";
import { Assign,If,Evaluate,Variable } from "../../tree/statement.js";
import { newObject } from "../adapters/apply.js";
import { nativeCallee } from "../adapters/foreign.js";
import { handoff as startTask,retained } from "../adapters/roots.js";
import { binary,unary,reference,load,member,method0,named } from "../frame/expression.js";
import { onward } from "../slots/moved.js";
import { complete,checkAt } from "../statements/exits.js";
import { awaitTask } from "../suspension/resume.js";
import { settleCaptures } from "../types/environment.js";
import { plainFunction,valueOf } from "../types/receiver.js";
import { valueType } from "../types/typing.js";
import { armOut } from "../values/arm.js";
import { filled } from "../values/array.js";
import { constantOperand } from "../values/constant.js";
import { single,convert,arithmetic,relation,operands } from "../values/number.js";
import { showPart,join } from "../values/text.js";
import { test,widen } from "../values/union.js";
import { view } from "../values/view.js";
import { prepareCall,handoff,invoke } from "./calls.js";
import { installField,appendRange,installGroup } from "./construction.js";
import { observe,save,projectField } from "./places.js";
import {
    Literal,
    Read,
    Projection,
    TypeTest,
    Cast,
    Scalar,
    Negate,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Construct,
    Fill,
    Interpolate,
    FunctionValue,
    Call,
    Start,
    Wait,
} from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";

export function writeUse(frame: mut<Frame>, use: Use): ExpressionId | null {
    const node=frame.body.expression(use.expression);
const value=writeExpression(frame,use.expression);
if(value===null){return null;}
const observed=observe(frame,use,value);
const saved=use.save;
let result=observed;
if(saved!==null){
 result=save(frame,saved,observed);
 if(is<Lend>(use.access)){result=load(frame.link.tree,result,use.mode.mutable());}
}
complete(frame,use.observe);
return result;
}

export function writeExpression(frame: mut<Frame>, id: ExpressionRef): ExpressionId | null {
    const node=frame.body.expression(id).kind;
if(is<Literal>(node)){return writeLiteral(frame,id,node);}
if(is<Read>(node)){return writeRead(frame,id,node);}
if(is<Projection<Use>>(node)){return writeProjection(frame,id,node);}
if(is<TypeTest<Use>>(node)){return writeTypeTest(frame,id,node);}
if(is<Cast<Use>>(node)){return writeCast(frame,id,node);}
if(is<Scalar<Use>>(node)){return writeScalar(frame,id,node);}
if(is<Negate<Use>>(node)){return writeNegate(frame,id,node);}
if(is<Compare<Use>>(node)){return writeCompare(frame,id,node);}
if(is<Prefix<Use>>(node)){return writePrefix(frame,id,node);}
if(is<Conditional<Use>>(node)){return writeConditional(frame,id,node);}
if(is<ShortCircuit<Use>>(node)){return writeShortCircuit(frame,id,node);}
if(is<Coalesce<Use>>(node)){return writeCoalesce(frame,id,node);}
if(is<Construct<Use>>(node)){return writeConstruct(frame,id,node);}
if(is<Fill>(node)){return writeFill(frame,id,node);}
if(is<Interpolate<Use>>(node)){return writeInterpolate(frame,id,node);}
if(is<FunctionValue<Use>>(node)){return writeFunctionValue(frame,id,node);}
if(is<Call<Use, Invocation>>(node)){return writeCall(frame,id,node);}
if(is<Start<Use>>(node)){return writeStart(frame,id,node);}
return writeWait(frame,id,node);
}

function writeLiteral(frame: mut<Frame>, id: ExpressionRef, node: Literal): ExpressionId | null {
    return constantOperand(frame.link,frame.link.program,node.constant);
}

function writeRead(frame: mut<Frame>, id: ExpressionRef, node: Read): ExpressionId | null {
    const root=node.root;
if(is<BindingRef>(root)){return frame.local(root);}
const binding=frame.link.constant(root);
return reference(frame.link.tree,binding);
}

function writeProjection(frame: mut<Frame>, id: ExpressionRef, node: Projection<Use>): ExpressionId | null {
    const base=required(frame,node.base);
const type=frame.body.expression(node.base.expression).type;
const part=node.part;
if(is<Field>(part)){return projectField(frame,type,part.position,base);}
if(is<SharedField>(part)){
 const name=fieldName(frame.link.program,type,part.name);
 return member(frame.link.tree,base,name);
}
if(is<ArmValue>(part)){return armOut(frame.link,type,part.type,base);}
if(is<Element<Use>>(part)){
 const selector=required(frame,part.selector);
 checkAt(frame,part.bounds);
 return frame.link.tree.expressions.add(new Subscript(base,selector));
}
return load(frame.link.tree,base,null);
}

function writeTypeTest(frame: mut<Frame>, id: ExpressionRef, node: TypeTest<Use>): ExpressionId | null {
    const value=required(frame,node.value);return test(frame,node,value);
}

function writeCast(frame: mut<Frame>, id: ExpressionRef, node: Cast<Use>): ExpressionId | null {
    const value=required(frame,node.value);
const expression=frame.body.expression(id);
const conversion=node.numeric;
if(conversion!==null){
 const where=frame.link.place(expression.site);
 return convert(frame.link,conversion,value,where);
}
const delivery=node.delivery;
if(delivery!==null){return view(frame,delivery,value);}
return widen(frame,node,value,expression.type);
}

function writeScalar(frame: mut<Frame>, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
    const left=required(frame,node.left);
const other=node.right;
if(other===null){return single(frame.link,node.operation,left);}
const right=required(frame,other);
const place=frame.link.place(frame.body.expression(id).site);
return arithmetic(frame.link,node.operation,left,right,place);
}

function writeNegate(frame: mut<Frame>, id: ExpressionRef, node: Negate<Use>): ExpressionId | null {
    const value=required(frame,node.value);return unary(frame.link.tree,operatorNot,value);
}

function writeCompare(frame: mut<Frame>, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    const left=required(frame,node.left);
const right=required(frame,node.right);
const op=relation(node.relation);
const subject=node.subject;
if(is<NumericDomain>(subject)){return operands(frame.link,subject,op,left,right);}
return binary(frame.link.tree,op,left,right);
}

function writePrefix(frame: mut<Frame>, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    for(let i:uint32=0;i<rowCount(node.effects);i+=1){
 const effect=rowAt(node.effects,i);
 const value=writeUse(frame,effect);
 if(value!==null){frame.statement(new Evaluate(value,false));}
 complete(frame,effect.handoff);
}
return writeUse(frame,node.result);
}

function writeConditional(frame: mut<Frame>, id: ExpressionRef, node: Conditional<Use>): ExpressionId | null {
    const condition=required(frame,node.test);
const result=joinPlace(frame,id);
const yes=branchValue(frame,result,node.yes);
const no=branchValue(frame,result,node.no);
frame.statement(new If(condition,yes,no));
return result;
}

function writeShortCircuit(frame: mut<Frame>, id: ExpressionRef, node: ShortCircuit<Use>): ExpressionId | null {
    const left=required(frame,node.left);
const result=frame.temporary(left,false);
const condition=node.decisive?unary(frame.link.tree,operatorNot,result):result;
const other=branchValue(frame,result,node.right);
frame.statement(new If(condition,other,null));
return result;
}

function writeCoalesce(frame: mut<Frame>, id: ExpressionRef, node: Coalesce<Use>): ExpressionId | null {
    const first=required(frame,node.left);
const value=frame.temporary(first,false);
const none=frame.link.tree.expressions.add(absent);
const present=binary(frame.link.tree,operatorIsNot,value,none);
const result=joinPlace(frame,id);
frame.begin();
const inner=method0(frame.link.tree,value,"value");
if(result!==null){frame.statement(new Assign(result,inner));}
const yes=frame.end();
const no=branchValue(frame,result,node.fallback);
frame.statement(new If(present,yes,no));
return result;
}

function writeConstruct(frame: mut<Frame>, id: ExpressionRef, node: Construct<Use>): ExpressionId | null {
    const type=frame.body.expression(id).type;
const kind=frame.link.program.types.kind(type);
const collection=kind.same(kindArray)||kind.same(kindList);
let fields=new IdList<Expression>();
if(collection){
 const value=filled(frame,type);
 save(frame,node.receiver,value);
}else{frame.link.initializers.append(type);}
for(let i:uint32=0;i<rowCount(node.parts);i+=1){
 const part=rowAt(node.parts,i);
 if(is<Initializer<Use>>(part)){
 const value=required(frame,part.value);
 if(collection){installField(frame,node.receiver,part,value);}
 else{recordField(frame,type,part,value,fields);}
 }else if(is<AppendRange<Use>>(part)){
 const value=required(frame,part.source);
 appendRange(frame,node.receiver,part,value);
 }else{
 const value=required(frame,part.source);
 installGroup(frame,part,value);
 for(let j:uint32=0;j<rowCount(part.fields);j+=1){
 const field=rowAt(part.fields,j);
 const item=required(frame,field.value);
 recordField(frame,type,field,item,fields);
 }
 }
}
complete(frame,node.complete);
if(collection){
 const value=frame.local(node.receiver);
 return onward(frame.link,type,value);
}
return newObject(frame.link,type,move(fields));
}

function writeFill(frame: mut<Frame>, id: ExpressionRef, node: Fill): ExpressionId | null {
    return filled(frame,frame.body.expression(id).type);
}

function writeInterpolate(frame: mut<Frame>, id: ExpressionRef, node: Interpolate<Use>): ExpressionId | null {
    let items=new IdList<Expression>();
for(let i:uint32=0;i<rowCount(node.parts);i+=1){
 const part=rowAt(node.parts,i);
 const type=frame.body.expression(part.expression).type;
 const value=required(frame,part);
 items.append(showPart(frame,type,value));
}
return join(frame,items);
}

function writeFunctionValue(frame: mut<Frame>, id: ExpressionRef, node: FunctionValue<Use>): ExpressionId | null {
    const expr=frame.body.expression(id);
const selection=expr.kernel;
const target=node.functionId;
let values=new IdList<Expression>();
for(let i:uint32=0;i<rowCount(node.captures);i+=1){
 const capture=rowAt(node.captures,i);
 const value=required(frame,capture);
 values.append(value);
 complete(frame,capture.handoff);
}
if(selection!==null && is<Forward>(selection)){
 const specialized=frame.link.host(selection.number);
 return reference(frame.link.tree,specialized);
}
if(is<Id<ClosureKey>>(target)){
 const number=frame.link.names.callables.closure(target);
 if(values.count()===0){return plainFunction(frame.link,expr.type,number);}
 const object=settleCaptures(frame,target,values);
 return valueOf(frame.link,expr.type,number,object,null);
}
if(is<Id<InstanceKey>>(target)){
 const name=frame.link.instance(target);
 return reference(frame.link.tree,name);
}
return nativeCallee(frame.link,target,null);
}

function writeCall(frame: mut<Frame>, id: ExpressionRef, node: Call<Use, Invocation>): ExpressionId | null {
    const expr=frame.body.expression(id);
const callee=node.callee;
const receiver=node.receiver;
let args=new IdList<Expression>();
const callable=callee===null?null:required(frame,callee);
if(receiver!==null){args.append(required(frame,receiver));}
for(let i:uint32=0;i<rowCount(node.inputs);i+=1){
 args.append(required(frame,rowAt(node.inputs,i)));
}
frame.site=expr.site;
frame.prepared=callable;
const target=prepareCall(frame,expr,node,args);
handoff(frame,node,args);
const value=invoke(frame,node,target,args);
frame.prepared=null;
if(value!==null && node.target.retainsTask){return retained(frame,node.target,expr.type,value);}
return value;
}

function writeStart(frame: mut<Frame>, id: ExpressionRef, node: Start<Use>): ExpressionId | null {
    const task=required(frame,node.task);
const type=frame.body.expression(node.task.expression).type;
return startTask(frame.link,type,task,frame.loop,node.background);
}

function writeWait(frame: mut<Frame>, id: ExpressionRef, node: Wait<Use, Suspension>): ExpressionId | null {
    const task=required(frame,node.task);
return awaitTask(frame,node.waiting,task);
}

export function required(frame:mut<Frame>,use:Use):ExpressionId{
 const result=writeUse(frame,use);
 if(result===null){throw new Error("A value operand has no native value");}
 return result;
}
function recordField(frame:mut<Frame>,type:TypeId,field:Initializer<Use>,value:ExpressionId,fields:mut<IdList<Expression>>):void{
 const row=fieldAt(frame.link.program,type,field.position);
 const name=fieldName(frame.link.program,type,row.name);
 fields.append(named(frame.link.tree,name,value));
 complete(frame,field.install);
}
function joinPlace(frame:mut<Frame>,id:ExpressionRef):ExpressionId|null{
 const type=frame.body.expression(id).type;
 if(frame.link.program.types.kind(type).same(kindVoid)){return null;}
 const form=valueType(frame.link,type);
 const name=frame.link.tree.bindings.add(new Binding(null));
 frame.statement(new Variable(name,form,null));
 return reference(frame.link.tree,name);
}
function branchValue(frame:mut<Frame>,target:ExpressionId|null,use:Use):Block{
 frame.begin();
 const value=writeUse(frame,use);
 if(value!==null){
 if(target===null){frame.statement(new Evaluate(value,false));}
 else{frame.statement(new Assign(target,value));}
 }
 complete(frame,use.handoff);
 return frame.end();
}
