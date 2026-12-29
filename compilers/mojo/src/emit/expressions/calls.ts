import { Id } from "@base/identity/id";
import type { ExternalKey,InstanceKey,ClosureKey } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import { Error,is,type uint32 } from "@platform/core";
import { rowCount,rowAt } from "@platform/list";
import { Callable,DispatchSlot,Forward } from "@program/targets/control/bodies";
import { Immediate } from "@program/targets/control/events";
import { invoke as invokeNative,reference,typeValue } from "../frame/expression.js";
import { prepareLibrary } from "../adapters/library.js";
import { foreignCall } from "../adapters/foreign.js";
import { deviceCall } from "../adapters/device.js";
import { machineCall } from "../operations/machine.js";
import { valueType } from "../types/typing.js";
import { callResult,complete } from "../statements/exits.js";
import { viewCall } from "../values/view.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Expression as SelectedExpression, Invocation } from "@program/targets/control/bodies";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

export function prepareCall(
    frame: mut<Frame>,
    expression: SelectedExpression,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    const invocation=call.target;
const target=invocation.target;
const specialized=expression.kernel;
if(is<Id<ExternalKey>>(target)){
 return prepareLibrary(frame,invocation,values,target,expression);
}
if(specialized!==null && is<Forward>(specialized)){
 const name=frame.link.host(specialized.number);
 return reference(frame.link.tree,name);
}
if(invocation.device!==null){
 const index=frame.link.gpu.routine(invocation);
 const binding=frame.link.deviceRoutine(index);
 return reference(frame.link.tree,binding);
}
if(is<Id<InstanceKey>>(target)){
 const binding=frame.link.instance(target);
 return reference(frame.link.tree,binding);
}
if(is<Id<ClosureKey>>(target)){
 const binding=frame.link.closure(target);
 return reference(frame.link.tree,binding);
}
if(is<Callable>(target)){
 const callee=frame.prepared;
 if(callee===null){throw new Error("Missing evaluated callable");}
 return callee;
}
if(is<DispatchSlot>(target)){return values.at(0);}
return typeValue(frame.link.tree,valueType(frame.link,target.type));
}

export function handoff(frame: mut<Frame>, call: Call<Use, Invocation>, values: mut<IdList<Expression>>): void {
    const callee=call.callee;
const receiver=call.receiver;
if(callee!==null){activate(frame,callee);}
if(receiver!==null){activate(frame,receiver);}
for(let i:uint32=0;i<rowCount(call.inputs);i+=1){activate(frame,rowAt(call.inputs,i));}
complete(frame,call.handoff);
}

export function invoke(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation=call.target;
const chosen=invocation.target;
let result:ExpressionId|null=null;
if(is<MachineTarget>(chosen)){
 result=machineCall(frame,invocation,values,chosen);
}else if(invocation.device!==null){
 result=deviceCall(frame,invocation,values);
}else if(is<Id<ExternalKey>>(chosen)){
 result=foreignCall(frame.link,frame.loop,chosen,values);
}else{
 let args=new IdList<Expression>();
 const receiver=call.receiver;
 const start:uint32=receiver!==null?1:0;
 if(receiver!==null){args.append(values.at(0));}
 if(invocation.requiresExecutor){
 const loop=frame.loop;
 if(loop===null){throw new Error("Missing selected executor");}
 args.append(loop);
 }
 for(let i=start;i<values.count();i+=1){args.append(values.at(i));}
 if(is<DispatchSlot>(chosen)){
 result=viewCall(frame,invocation,args,chosen);
 }else{
 result=invokeNative(frame.link.tree,target,args);
 }
}
return callResult(frame,call.invoke,result,invocation.fails);
}

function activate(frame:mut<Frame>,input:Use):void{
 const right=input.activation;
 if(right!==null && !is<Immediate>(right)){complete(frame,input.handoff);}
}
