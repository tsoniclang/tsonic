import { Id } from "@base/identity/id";
import { is,Error } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { Guarded,Install } from "@program/targets/control/cleanup";
import type { Expression } from "../../tree/expression.js";
import { If,Protect } from "../../tree/statement.js";
import { onFailure } from "../statements/exits.js";
import { install } from "../statements/stores.js";
import { guard,applyChanges,writeEnd } from "./ends.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import { type GeneralRef, StepRef } from "@program/targets/control/cleanup";

export function writeGeneral(frame: mut<Frame>, plan: GeneralRef): void {
    const steps=rowAt(frame.cleanup.generals,plan.position).steps;
if(rowCount(steps)!==0){writeStep(frame,new StepRef(plan,0));}
}

export function writeStep(frame: mut<Frame>, at: StepRef): void {
    const steps=rowAt(frame.cleanup.generals,at.plan.position).steps;
const step=rowAt(steps,at.position);
if(is<Guarded>(step)){
 const key=step.sample;
 const read=frame.samples.lookup(key.scope.position,key.position);
 const test=read===null?guard(frame,key):new Id<Expression>(read);
 const yes=step.yes;
 const no=step.no;
 frame.begin();
 if(yes!==null){writeStep(frame,yes);}
 const passing=frame.end();
 frame.begin();
 if(no!==null){writeStep(frame,no);}
 const failing=frame.end();
 frame.statement(new If(test,passing,failing));
 return;
}
applyChanges(frame,step.before);
const failure=step.failure;
if(failure!==null){frame.begin();}
const work=step.work;
if(is<Install>(work)){
 const value=rowAt(frame.cleanup.entries,work.entry.position).install;
 if(value===null){throw new Error("Install step without prepared value");}
 install(frame,value);
}else{writeEnd(frame,work,step.site);}
if(failure!==null){
 const body=frame.end();
 const handler=onFailure(frame,failure);
 frame.statement(new Protect(body,handler,null));
}
const next=step.success;
if(next!==null){writeStep(frame,next);}
}
