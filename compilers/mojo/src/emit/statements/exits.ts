import { needsFrame } from "../../selection/frames.js";
import { finishStep } from "../suspension/resume.js";
import { Leave,type Point,ExpressionRef,type StatementRef } from "@core/bodies/structure";
import { Error,is,type uint32 } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { AlwaysCheck,BoundCheck,BreakTo,Closing,ContinueAt,Path,Raise,ReturnResult,type Outcome } from "@program/targets/control/events";
import { kindVoid,kindNever } from "@types/domains/domains";
import { runtimeCheckindex,runtimeSplitcheck } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Assign,Evaluate,Handler,Protect,Return,Raise as Throw,Variable,jumpBreak,jumpContinue } from "../../tree/statement.js";
import { runtimeCall3 } from "../adapters/apply.js";
import { applyChanges,checkedValue } from "../cleanup/ends.js";
import { enterCleanup } from "../cleanup/entries.js";
import { eventAt,outcomesAt } from "../frame/events.js";
import { reference,take,type ExpressionId } from "../frame/expression.js";
import { movedOut } from "../slots/moved.js";
import { valueType } from "../types/typing.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, Pending, Arrival } from "@program/targets/control/events";

export function depart(frame: mut<Frame>, exit: Departure): void {
    const outer=frame.context;
const pending=exit.pending;
const payload=pending.payload;
if(payload!==null && is<Raise>(pending.reason) && frame.failure!==null){
 const failure=frame.failure;
 frame.bind(payload,failure);
}
enterCleanup(frame,exit);
arrive(frame,exit.arrival,pending);
frame.context=outer;
}

export function arrive(frame: mut<Frame>, arrival: Arrival, pending: Pending): void {
    const reason=pending.reason;
const payload=pending.payload;
if(is<ReturnResult>(reason)){
 if(payload===null){if(needsFrame(frame.body)){finishStep(frame,null);}else{frame.statement(new Return(null));}return;}
 const value=frame.local(payload);
 const type=frame.body.binding(payload).type;
 const given=pending.mode.owned()?movedOut(frame.link,type,value):value;
 if(needsFrame(frame.body)){finishStep(frame,given);}else{frame.statement(new Return(given));}
}else if(is<Raise>(reason)){
 const error=payload===null?frame.failure:frame.local(payload);
 if(error===null){throw new Error("Missing pending failure");}
 const value=take(frame.link.tree,error);
 frame.statement(new Throw(value));
}else if(is<BreakTo>(reason)){frame.statement(jumpBreak);}
else if(is<ContinueAt>(reason)){frame.statement(jumpContinue);}
else if(is<Closing>(reason)){if(needsFrame(frame.body)){finishStep(frame,null);}else{frame.statement(new Return(null));}}
}

export function follow(frame:mut<Frame>,edge:Outcome|null):void{
 if(edge!==null && is<Path>(edge)){depart(frame,edge.transfer);}
}

export function complete(frame:mut<Frame>,point:Point):void{
 const event=eventAt(frame.body,point);
 if(!event.reachable){return;}
 const edges=outcomesAt(event,frame.context);
 applyChanges(frame,event.changes);
 follow(frame,edges.completed);
}

export function leaving(frame:mut<Frame>,id:StatementRef,value:ExpressionId|null):boolean{
 const events=frame.body.statement(id).events;
 for(let i:uint32=0;i<rowCount(events);i+=1){
 const event=rowAt(events,i);
 if(!is<Leave>(event.phase)){continue;}
 if(!event.reachable){return true;}
 const answers=outcomesAt(event,frame.context);
 const transfer=answers.left??answers.completed;
 if(transfer!==null && is<Path>(transfer)){
 const payload=transfer.transfer.pending.payload;
 if(payload!==null && value!==null){frame.bind(payload,value);}
 applyChanges(frame,event.changes);
 depart(frame,transfer.transfer);
 return true;
 }
 }
 return false;
}

export function onFailure(frame:mut<Frame>,departure:Departure):Handler{
 const name=frame.link.tree.bindings.add(new Binding("failure"));
 const old=frame.failure;
 frame.failure=reference(frame.link.tree,name);
 frame.begin();
 depart(frame,departure);
 const recovery=frame.end();
 frame.failure=old;
 return new Handler(name,recovery);
}

export function callResult(frame:mut<Frame>,point:Point,value:ExpressionId|null,fails:boolean):ExpressionId|null{
 const node=point.node;
 if(!is<ExpressionRef>(node)){throw new Error("Call event outside expression");}
 const type=frame.body.expression(node).type;
 const kind=frame.link.program.types.kind(type);
 const returns=!kind.same(kindVoid)&&!kind.same(kindNever);
 const event=eventAt(frame.body,point);
 const outcomes=outcomesAt(event,frame.context);
 const failure=outcomes.failed;
 let result=value;
 if(fails && failure!==null && is<Path>(failure) && value!==null){
 const name=frame.link.tree.bindings.add(new Binding(null));
 if(returns){
 const form=valueType(frame.link,type);
 frame.statement(new Variable(name,form,null));
 result=reference(frame.link.tree,name);
 }else{result=null;}
 frame.begin();
 if(result===null){frame.statement(new Evaluate(value,true));}
 else{frame.statement(new Assign(result,value));}
 const call=frame.end();
 const handler=onFailure(frame,failure.transfer);
 frame.statement(new Protect(call,handler,null));
 }else if(!returns && value!==null){
 frame.statement(new Evaluate(value,true));
 result=null;
 }
 if(result!==null && outcomes.completed!==null && is<Path>(outcomes.completed)){
 result=frame.temporary(result,false);
 }
 complete(frame,point);
 return result;
}

export function checkAt(frame:mut<Frame>,point:Point):void{
 const event=eventAt(frame.body,point);
 const check=event.check;
 if(check!==null && is<BoundCheck>(check) && is<AlwaysCheck>(check.policy)){
 const index=checkedValue(frame,check.index);
 const length=checkedValue(frame,check.length);
 const place=frame.link.place(event.site);
 const checkValue=runtimeCall3(frame.link,check.inclusive?runtimeSplitcheck:runtimeCheckindex,index,length,place);
 const failed=outcomesAt(event,frame.context).failed;
 if(failed!==null && is<Path>(failed)){
 frame.begin();
 frame.statement(new Evaluate(checkValue,true));
 const body=frame.end();
 const handler=onFailure(frame,failed.transfer);
 frame.statement(new Protect(body,handler,null));
 }else{frame.statement(new Evaluate(checkValue,true));}
 }
 complete(frame,point);
}
