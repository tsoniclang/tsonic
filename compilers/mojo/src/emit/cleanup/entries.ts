import { is,Error,type uint32 } from "@platform/core";
import { rowAt,rowCount } from "@platform/list";
import { Ordered,OrderedStart,StepRef } from "@program/targets/control/cleanup";
import { truth } from "../frame/expression.js";
import { guard,applyChanges } from "./ends.js";
import { writeOrdered } from "./ordered.js";
import { writeStep } from "./general.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import { type Departure, EntryKey } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { List } from "@platform/list";
import type { Region } from "@program/targets/control/cleanup";
import type { BindingRef } from "@core/bodies/structure";

export function projectCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    return body.cleanup(retained);
}

export function finishScope(frame: mut<Frame>, region: Region | null): void {
    if(region===null){return;}
for(let i:uint32=0;i<rowCount(region.initial);i+=1){frame.flags.pop();}
}

export function enterCleanup(frame: mut<Frame>, departure: Departure): void {
    applyChanges(frame,departure.changes);
entryBlock(frame,departure.entry);
}

export function entryBlock(frame: mut<Frame>, key: EntryKey): void {
    const item=rowAt(frame.cleanup.entries,key.position);
if(item.key.owner.serial!==key.owner.serial){throw new Error("Cleanup belongs to another activation");}

for(let i:uint32=0;i<rowCount(item.sample);i+=1){
 const sample=rowAt(item.sample,i);
 const original=guard(frame,sample);
 const snapshot=frame.temporary(original,false);
 frame.samples.insert(sample.scope.position,sample.position,snapshot.position);
}
applyChanges(frame,item.changes);
const work=item.start;
if(is<OrderedStart>(work)){
 const scope=item.scope;
 if(scope===null){throw new Error("Ordered cleanup without scope");}
 const region=rowAt(frame.cleanup.regions,scope.position);
 if(region===null||!is<Ordered>(region.form)){throw new Error("Missing ordered cleanup region");}
 writeOrdered(frame,item,region.form,work);
}else if(is<StepRef>(work)){writeStep(frame,work);}
for(let i:uint32=0;i<rowCount(item.sample);i+=1){frame.samples.pop();}
const next=item.success;
if(is<EntryKey>(next)){entryBlock(frame,next);}
}

export function enterScope(frame:mut<Frame>,region:Region|null):void{
 if(region===null){return;}
 for(let i:uint32=0;i<rowCount(region.initial);i+=1){
 const initial=rowAt(region.initial,i);
 const value=truth(frame.link.tree,initial.value);
 const flag=frame.temporary(value,false);
 frame.flags.insert(initial.guard.scope.position,initial.guard.position,flag.position);
 }
}
