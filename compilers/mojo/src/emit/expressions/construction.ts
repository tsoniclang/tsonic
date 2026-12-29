import {kindList} from "@types/domains/domains";
import { Assign,Evaluate } from "../../tree/statement.js";
import { intrinsicLen } from "../../tree/intrinsic.js";
import { operatorAdd } from "../../tree/operator.js";
import { method1,binary,integer,invoke1 } from "../frame/expression.js";
import { eventAt } from "../frame/events.js";
import { complete } from "../statements/exits.js";
import { save,projectField } from "./places.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { BindingRef } from "@core/bodies/structure";
import type { AppendRange, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function installField(
    frame: mut<Frame>,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    const type=frame.body.binding(receiver).type;
const base=frame.local(receiver);
if(frame.link.program.types.kind(type).same(kindList)){
 const added=method1(frame.link.tree,base,"append",value);
 frame.statement(new Evaluate(added,true));
}else{
 const target=projectField(frame,type,field.position,base);
 frame.statement(new Assign(target,value));
}
complete(frame,field.install);
}

export function appendRange(
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    const base=frame.local(receiver);
const event=eventAt(frame.body,range.install);
const suffix=integer(frame.link.tree,range.remaining);
const length=frame.link.tree.expressions.add(intrinsicLen);
const count=invoke1(frame.link.tree,length,value);
const size=invoke1(frame.link.tree,length,base);
const both=binary(frame.link.tree,operatorAdd,size,count);
const total=binary(frame.link.tree,operatorAdd,both,suffix);
const reserve=method1(frame.link.tree,base,"reserve",total);
frame.statement(new Evaluate(reserve,true));
const appended=method1(frame.link.tree,base,event.giveTo===null?"extend":"append_move",value);
frame.statement(new Evaluate(appended,true));
complete(frame,range.install);
}

export function installGroup(frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
    save(frame,group.binding,value);
}
