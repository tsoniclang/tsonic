import {Device} from "@program/targets/control/bodies";
import {fixedCapture} from "./types/fixed.js";
import type { ClosureKey } from "@core/storage/key";
import { Error } from "@platform/core";
import { Binding } from "../tree/binding.js";
import { conventionRead } from "../tree/type.js";
import { load,method0 } from "./frame/expression.js";
import { capturedInput } from "./types/environment.js";
import { whichType } from "./types/typing.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { is,type uint32 } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { attrCname,attrDeprecated,attrInline } from "@program/rows/attributes";
import { Host,Executor,ConstructorBody } from "@program/targets/control/bodies";
import { runtimeFailure } from "../runtime/catalog.js";
import { receiver } from "../tree/expression.js";
import { Deprecation,RoutineLabels } from "../tree/routine.js";
import { Outcome } from "../tree/type.js";
import { member,reference,type ExpressionId } from "./frame/expression.js";
import { captureName } from "./types/environment.js";
import { inputForm,loopParameter,resultType } from "./types/typing.js";
import type { mut } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Block } from "../tree/block.js";
import { Routine } from "../tree/routine.js";
import type { Run } from "../tree/run.js";
import { Parameter } from "../tree/type.js";
import type { Frame } from "./frame/frame.js";
import type { Link } from "./frame/link.js";

export function bindInputs(frame: mut<Frame>): Run<Parameter> {
    let inputs=new IdList<Parameter>();
const sig=frame.body.signature;
const identity=frame.body.id;
if(is<Device>(frame.body.domain)){
 const at=frame.link.tree.bindings.add(new Binding("position"));
 const module=frame.link.gpu.provider;
 const binding=frame.link.library(module,"At");
 const type=frame.link.plain(binding);
 inputs.append(frame.link.tree.parameters.add(new Parameter(conventionRead,at,type)));
 frame.link.gpu.position=reference(frame.link.tree,at);
 for(let i:uint32=0;i<rowCount(sig.captures);i+=1){
 const name=frame.link.tree.bindings.add(new Binding(captureName(i)));
 const form=fixedCapture(frame.link,frame.body,i);
 inputs.append(frame.link.tree.parameters.add(new Parameter(conventionRead,name,form)));
 const value=reference(frame.link.tree,name);
 frame.bind(rowAt(sig.captures,i),value);
 }
}
if(is<ConstructorBody>(frame.body.form)&&is<Id<InstanceKey>>(identity)){
 const number=frame.link.names.constructors.number(identity);
 if(number!==0){
 const which=whichType(frame.link,number);
 const name=frame.link.tree.bindings.add(new Binding("which"));
 inputs.append(frame.link.tree.parameters.add(new Parameter(conventionRead,name,which)));
 }
}
for(let i:uint32=0;i<rowCount(sig.implicit);i+=1){
 const input=rowAt(sig.implicit,i);
 if(is<Executor>(input.purpose)){
 const loop=loopParameter(frame.link,inputs);
 frame.loop=loop;
 frame.bind(input.binding,loop);
 }else if(is<Host>(frame.body.domain)){
 const closure=frame.body.id;
 if(!is<Id<ClosureKey>>(closure)){throw new Error("An environment requires a selected closure");}
 const pointer=capturedInput(frame.link,closure,inputs);
 const value=load(frame.link.tree,pointer,true);
 frame.environment=value;
 frame.bind(input.binding,value);
 }
}
const object=sig.receiver;
if(object!==null){
 const id=frame.body.id;
 if(is<Id<InstanceKey>>(id)&&frame.link.names.methods.name(id)!==null && is<Host>(frame.body.domain)){
 const self=frame.link.tree.expressions.add(receiver);
 frame.bind(object,self);
 }else{parameter(frame,object,inputs);}
}
const form=frame.body.form;
if(is<ConstructorBody>(form)){
 const self=frame.link.tree.expressions.add(receiver);
 frame.bind(form.receiver,self);
}
const environment=frame.environment;
if(environment!==null){
 for(let i:uint32=0;i<rowCount(sig.captures);i+=1){
 const capture=rowAt(sig.captures,i);
 const field=member(frame.link.tree,environment,captureName(i));
 const row=frame.body.binding(capture);
 const key=frame.body.id;
 const value=is<Id<ClosureKey>>(key)&&row.mode.owned()&&frame.link.layout.environments.needsEnd(key)?method0(frame.link.tree,field,"at"):field;
 frame.bind(capture,value);
 }
}
for(let i:uint32=0;i<rowCount(sig.parameters);i+=1){parameter(frame,rowAt(sig.parameters,i),inputs);}
return frame.link.tree.parameters.run(inputs);
}

export function sourceRoutine(link: mut<Link>, body: SelectedBody, inputs: Run<Parameter>, code: Block): Routine {
    const result=body.signature.result;
const output=is<ConstructorBody>(body.form)?null:resultType(link,result.type,result.mode.owned(),result.mode.mutable());
const error=body.signature.fails && is<Host>(body.domain)?link.runtimeType(runtimeFailure):null;
const outcome=new Outcome(output,error);
const key=body.id;
if(!is<Id<InstanceKey>>(key)||link.program.attributes.count()===0){
 return new Routine(inputs,outcome,code,false,null);
}
const id=key;
const subject = link.program.instance(id).origin;
    const inline = link.program.attributes.find(subject, attrInline) !== null;
    const name = is<Host>(body.domain) ? link.program.attributes.find(subject, attrCname) : null;
    const old = link.program.attributes.find(subject, attrDeprecated);
    const signature = link.program.instance(id).signature;
    let notes = new IdList<Deprecation>();
    const first: uint32 = signature.receiver ? 1 : 0;
    for (let i: uint32 = first; i < signature.inputs.count; i += 1) {
        const row = link.program.attributes.parameter(subject, i - first, attrDeprecated);
        if (row === null) {
            continue;
        }
        const note = new Deprecation(i - first, row.member, link.program.attributes.text(row));
        notes.append(link.tree.notes.add(note));
    }
    if (old === null && name === null && notes.count() === 0) {
        return new Routine(inputs, outcome, code, inline, null);
    }
    const symbol = name === null ? null : link.program.attributes.text(name);
    const message = old === null ? null : link.program.attributes.text(old);
    const labels = new RoutineLabels(symbol, message, link.tree.notes.run(notes));
    return new Routine(inputs, outcome, code, inline, labels);

}

function parameter(frame:mut<Frame>,id:BindingRef,inputs:mut<IdList<Parameter>>):ExpressionId{
 const row=frame.body.binding(id);
 const form=inputForm(frame.link,row.type,row.mode);
 const name=frame.name(id);
 const item=frame.link.tree.parameters.add(new Parameter(form.convention,name,form.type));
 inputs.append(item);
 const value=reference(frame.link.tree,name);
 if(rowAt(frame.storage,id.position).field===null){frame.bind(id,value);}
 return value;
}
