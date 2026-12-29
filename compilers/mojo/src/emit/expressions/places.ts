import { is,type uint32 } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { SharedField } from "@core/bodies/expressions";
import { FieldPath,ArmPath,SavedIndex,Lend,SelectOnly,MoveValue } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import { kindArray,kindList } from "@types/domains/domains";
import { fieldName,fieldAt } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { Subscript } from "../../tree/expression.js";
import { Evaluate,Variable } from "../../tree/statement.js";
import { runtimeBox,runtimeLend,runtimeLendmut } from "../../runtime/catalog.js";
import { contentType } from "../types/typing.js";
import { constantOperand } from "../values/constant.js";
import { armOut } from "../values/arm.js";
import { runtimeCall } from "../adapters/apply.js";
import { movedOut,onward } from "../slots/moved.js";
import { reference,integer,load,member,method0,method1,typeValue,invoke0,invoke1 } from "../frame/expression.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Location, Use } from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";

export function selectPlace(frame: mut<Frame>, place: Location, value: ExpressionId): ExpressionId {
    const root=place.root;
let type=is<BindingRef>(root)?frame.body.binding(root).type:frame.link.program.constant(root).type;
let selected=value;
for(let i:uint32=0;i<rowCount(place.path);i+=1){
 const step=rowAt(place.path,i);
 if(is<FieldPath>(step)){
 selected=projectField(frame,type,step.index,selected);
 }else if(is<SharedField>(step)){
 selected=member(frame.link.tree,selected,fieldName(frame.link.program,type,step.name));
 }else if(is<SavedIndex>(step)){
 const saved=step.index;
 const index=is<BindingRef>(saved)?frame.local(saved):constantOperand(frame.link,frame.link.program,saved);
 selected=frame.link.tree.expressions.add(new Subscript(selected,index));
 }else if(is<ArmPath>(step)){
 selected=armOut(frame.link,type,step.type,selected);
 }else{
 selected=load(frame.link.tree,selected,null);
 }
 type=step.type;
}
return selected;
}

export function observe(frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    const node=frame.body.expression(use.expression);
const type=node.type;
const access=use.access;
if(is<SelectOnly>(access)){return value;}
if(is<Lend>(access)){
 if(use.save===null){return value;}
 return runtimeCall(frame.link,use.mode.mutable()?runtimeLendmut:runtimeLend,value);
}
if(node.place===null){return onward(frame.link,type,value);}
if(is<MoveValue>(access)){
 const root=node.place.root;
 if(is<BindingRef>(root)&&rowCount(node.place.path)===0){
 const binding=frame.body.binding(root);
 const form=rowAt(frame.storage,root.position);
 if(form.field!==null||binding.storage.conditional){
 const home=frame.home(root);
 return method0(frame.link.tree,home,"take");
 }
 }
 return movedOut(frame.link,type,value);
}
if(plainType(frame.link.program,type)){return value;}
return method0(frame.link.tree,value,"copy");
}

export function save(frame: mut<Frame>, id: BindingRef, value: ExpressionId): ExpressionId {
    const binding=frame.body.binding(id);
const form=rowAt(frame.storage,id.position);
const type=form.type;
if(type===null){frame.bind(id,value);return value;}
let given=value;
if(binding.storage.sharedCell){
 const raw=contentType(frame.link,binding.type,binding.mode);
 const box=frame.link.runtime(runtimeBox);
 const container=frame.link.typeOf1(box,raw);
 const make=typeValue(frame.link.tree,container);
 given=invoke1(frame.link.tree,make,value);
}
if(form.field!==null || binding.storage.conditional){
 if(form.field===null){
 const name=frame.name(id);
 const make=typeValue(frame.link.tree,type);
 const empty=invoke0(frame.link.tree,make);
 frame.statement(new Variable(name,type,empty));
 }
 const place=frame.home(id);
 const fill=method1(frame.link.tree,place,"fill",given);
 frame.statement(new Evaluate(fill,true));
}else{
 const name=frame.name(id);
 frame.statement(new Variable(name,type,given));
}
return frame.local(id);
}

export function location(frame:mut<Frame>,place:Location):ExpressionId{
 const root=place.root;
 if(is<BindingRef>(root)){
 const value=frame.local(root);
 return selectPlace(frame,place,value);
 }
 const name=frame.link.constant(root);
 const value=reference(frame.link.tree,name);
 return selectPlace(frame,place,value);
}

export function projectField(frame:mut<Frame>,type:TypeId,position:uint32,value:ExpressionId):ExpressionId{
 const kind=frame.link.program.types.kind(type);
 if(kind.same(kindArray)||kind.same(kindList)){
 const index=integer(frame.link.tree,position);
 return frame.link.tree.expressions.add(new Subscript(value,index));
 }
 const field=fieldAt(frame.link.program,type,position);
 const name=fieldName(frame.link.program,type,field.name);
 return member(frame.link.tree,value,name);
}
