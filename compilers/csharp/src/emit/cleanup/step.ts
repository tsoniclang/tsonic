// The end of one part of a struct or of an arrow. A type that contains itself goes to the stack of the pending ends, so
// that a long chain needs no long call stack.
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import { kindCallable, kindInterface, kindList } from "@types/domains/domains";
import { carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { ownStruct } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { payloadOf, type Scopes } from "../../layout/scopes.js";
import type { Shapes } from "../../layout/size.js";
import { itemType, slotType } from "../../layout/typing.js";
import { tagged } from "../../layout/union.js";
import { Member, Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { If, Line, ReleaseValue } from "../../tree/statement.js";
import { slotName, type Type } from "../../tree/type.js";
import { itemSlot, writtenOf } from "../types/declared.js";
import { ownCycle } from "./cycle.js";

export function location(source: Reference): Reference {
    let result = new Reference(source.slot);
    for (const member of source.fields) {
        result.fields.push(member);
    }
    return move(result);
}

// What the writer of an end reads, with the parameters of the struct or the arrow in scope.
export class EndStack {
    readonly shapes: borrow<Shapes, layout>;
    readonly program: borrow<Program, layout>;
    readonly releasing: borrow<Releasing, layout>;
    scopes: mut<Scopes, scopes>;

    constructor(layout: Layout, scopes: mut<Scopes>) {
        this.shapes = layout.shapes;
        this.program = layout.shapes.program;
        this.releasing = layout.releasing;
        this.scopes = scopes;
    }
}

// A part with its type as the declaration writes it.
export class Ending implements ImplicitlyCopyable {
    readonly slot: Type;
    // The term of the slot, or the type of one application where the writer made the slot itself.
    readonly type: TypeId;
    readonly fails: boolean;

    constructor(slot: Type, type: TypeId, fails: boolean) {
        this.slot = slot;
        this.type = type;
        this.fails = fails;
    }
}

export function endPart(steps: mut<EndStack>, part: Ending, place: owned<Reference>, end: mut<Routine>): void {
    const slot = part.slot;
    const carrier = steps.program.types.carrier(part.type);
    if (carrier !== null && carrierWord.same(carrier.kind)) {
        return;
    }
    const line = new Line("", 1, 1, true);
    if (end.stepped && carrier !== null && carrierUnsafeCell.same(carrier.kind)) {
        const item = itemSlot(steps.shapes, steps.scopes, slot, carrier.element);
        if (!actionOf(steps, item, carrier.element).isEmpty()) {
            place.fields.push(new Member("cell", null));
            endPart(steps, new Ending(item, carrier.element, part.fails), move(place), end);
            return;
        }
    }
    const action = end.stepped ? actionOf(steps, slot, part.type) : "";
    if (action.isEmpty()) {
        let release = new ReleaseValue(move(place), null);
        release.slot = slot;
        release.collect = end.collecting && part.fails;
        end.add(move(release), line);
        return;
    }
    const payload = slot.optional ? payloadOf(steps.program, writtenOf(slot, part.type)) : null;
    if (payload === null) {
        end.add(pushed(slot, action, move(place)), line);
        return;
    }
    // An absent value needs no place on the stack. The value leaves the Maybe<T> before its end.
    let inside = location(place);
    inside.fields.push(new Member("Leave()", null));
    place.fields.push(new Member("HasValue", null));
    const item = itemType(steps.shapes, steps.scopes, payload);
    const yes = end.child();
    end.enter(yes);
    end.add(pushed(item, actionOf(steps, item, payload.type), move(inside)), line);
    end.leave();
    const at = end.expressions.len();
    end.expressions.push(move(place));
    end.expressionTypes.push(end.result);
    end.add(new If(at, yes, null), line);
}

// A function is its own entry of the stack.
function pushed(slot: Type, action: string, place: owned<Reference>): ReleaseValue {
    let release = new ReleaseValue(move(place), null);
    release.slot = slot;
    release.action = slot.callable ? "Callable" : action;
    return move(release);
}

// Whether the value of a type can contain another value of the same type.
export function recursive(steps: EndStack, type: TypeId): boolean {
    const program: borrow<Program> = steps.program;
    if (steps.shapes.table.generics.number(type) !== null) {
        return ownCycle(program, steps.shapes.table.definitions, type);
    }
    return !program.types.open(type) && steps.releasing.group(type) !== null;
}

// What ends a value of the type step by step: Node, ListStep<Node, Node>. Empty for a type that does not contain itself.
export function actionOf(steps: mut<EndStack>, slot: Type, type: TypeId): string {
    if (slot.variable) {
        return "";
    }
    const program: borrow<Program> = steps.program;
    const written = writtenOf(slot, type);
    const payload = payloadOf(program, written);
    if (payload !== null) {
        const item = itemType(steps.shapes, steps.scopes, payload);
        const action = actionOf(steps, item, payload.type);
        return action.isEmpty() ? "" : `global::Tsonic.Runtime.MaybeStep<${slotName(item)}, ${action}>`;
    }
    const kind = program.types.kind(written.type);
    if (kind.same(kindList)) {
        const element = program.types.argument(written.type, 0);
        const item = itemSlot(steps.shapes, steps.scopes, slot, element);
        const action = actionOf(steps, item, element);
        return action.isEmpty() ? "" : `global::Tsonic.Runtime.ListStep<${slotName(item)}, ${action}>`;
    }
    const callable = kind.same(kindCallable);
    const binding = kind.same(kindInterface);
    if (!callable && !binding && !tagged(program, written.type) && !ownStruct(program, written.type)) {
        return "";
    }
    if (!recursive(steps, written.type)) {
        return "";
    }
    if (callable) {
        return `global::Tsonic.Runtime.CallableStep<${slotName(slot)}>`;
    }
    return binding ? "global::Tsonic.Runtime.Binding" : slotType(steps.shapes, steps.scopes, written).keyword;
}
