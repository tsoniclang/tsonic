import { BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import { Assign } from "../../tree/statement.js";
import { applyChanges } from "../cleanup/ends.js";
import { entryBlock } from "../cleanup/entries.js";
import { location } from "../expressions/places.js";
import { eventAt,outcomesAt } from "../frame/events.js";
import { movedOut } from "../slots/moved.js";
import { constantOperand } from "../values/constant.js";
import { complete } from "./exits.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Point } from "@core/bodies/structure";
import type { InstallValue } from "@program/targets/control/cleanup";

export function replace(
    frame: mut<Frame>,
    at: Point,
    place: ExpressionId,
    value: ExpressionId,
    installation: Point,
): void {
    const event=eventAt(frame.body,at);
const entry=outcomesAt(event,frame.context).replacement;
applyChanges(frame,event.changes);
if(entry!==null){entryBlock(frame,entry);return;}
frame.statement(new Assign(place,value));
complete(frame,installation);
}

export function install(frame: mut<Frame>, work: InstallValue): void {
    const target=location(frame,work.destination);
const source=work.source;
if(is<BindingRef>(source)){
 const value=frame.local(source);
 const type=frame.body.binding(source).type;
 const given=movedOut(frame.link,type,value);
 frame.statement(new Assign(target,given));
}else{
 const value=constantOperand(frame.link,frame.link.program,source);
 frame.statement(new Assign(target,value));
}
complete(frame,work.at);
}
