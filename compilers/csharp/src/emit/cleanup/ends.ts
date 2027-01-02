import { conditionRole, indexRole } from "@program/targets/selection/suggestions";
import { type Frame, stableHome } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type End, EndValue, EndRange, EndOffer } from "@program/targets/control/cleanup";
import { BindingRef } from "@core/bodies/structure";
import { rowCount, type List, rowAt } from "@platform/list";
import { carrierWord, carrierBlock } from "@types/rows/carrier";
import { location } from "../expressions/places.js";
import { Negated, Syntax, typedSyntax, runtimeCall, Invoke, Child, Reference } from "../../tree/expression.js";
import { Evaluate, Declare, While, Assign, If } from "../../tree/statement.js";
import { Cleanup } from "@core/storage/layout";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceId } from "@core/storage/key";
import { storedInput } from "../../layout/loan.js";
import { armType } from "../../layout/typing.js";
import { itemSlot } from "../types/declared.js";
import { ended } from "../values/transfer.js";
import { eventAt } from "../frame/events.js";
import type { Fault } from "@types/domains/operators";
import { kindCallable, kindInterface } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { BoundCheck, type Change, type Guard, Location, MeasuredLength } from "@program/targets/control/events";
import { Type } from "../../tree/type.js";
import type { ConstantId } from "@core/storage/constant";
import { constantOperand } from "../values/constant.js";

export function writeEnd(frame: mut<Frame>, source: Source, end: End): void {
    if (is<EndValue>(end)) {
        const root = end.value.root;
        if (
            is<BindingRef>(root) &&
            rowCount(end.value.path) === 0 &&
            frame.claimed !== null &&
            frame.claimed === root.position
        ) {
            return;
        }
        if (is<BindingRef>(root) && frame.homes.functions.containsKey(root.position)) {
            return;
        }
        const carrier = source.program.types.carrier(end.type);
        if (carrier !== null && carrierWord.same(carrier.kind)) {
            return;
        }
        const value = location(frame, source, end.value);
        const native = frame.routine.expressionTypes[value];
        if (native.variable || native.optional) {
            const call = ended(frame, native, value);
            frame.emit(new Evaluate(call));
            return;
        }
        if (carrier !== null && carrierBlock.same(carrier.kind)) {
            const free = frame.add(new Syntax(["", ".Free()"], [value]));
            frame.emit(new Evaluate(free));
            return;
        }
        if (source.program.types.open(end.type) || source.layout.shapes.table.generics.number(end.type) !== null) {
            if (native.called || source.program.types.kind(end.type).same(kindCallable)) {
                const held = end.value.root;
                const owner = new EndedOwner(source, end.type, is<BindingRef>(held) ? held : null);
                const call = endOwner(frame, owner, value, native.operation("End"));
                frame.emit(new Evaluate(call));
            } else if (native.storage()) {
                const call = ended(frame, native, value);
                frame.emit(new Evaluate(call));
            }
            return;
        }
        // The list of the runtime ends its own elements, with the types that stand in the body.
        const list = native.block && native.inlineStorage.isEmpty() && !native.borrowed;
        if (list && source.layout.releasing.group(end.type) === null) {
            const call = ended(frame, native, value);
            frame.emit(new Evaluate(call));
            return;
        }
        const hook = end.hook;
        const layout = source.program.cleanup(end.type);
        if (is<Cleanup>(layout) && layout.parts.count !== 0) {
            const type = end.type.position;
            frame.routine.endPolicies.push(type);
            const extra = source.layout.shapes.selected.facts.needsExecutorRelease(end.type)
                ? frame.routine.caller + ", "
                : "";
            const code = frame.add(
                new Syntax(
                    [`CompilerServices.Release${source.layout.shapes.table.endNames[type]}.End(${extra}ref `, ")"],
                    [value],
                ),
            );
            frame.emit(new Evaluate(code));
            return;
        }
        if (hook !== null) {
            endHook(frame, source, end, hook, value);
            return;
        }
        // A struct whose parts own nothing has no End.
        const owner = native;
        if (!owner.storage()) {
            return;
        }
        const call = endOwner(frame, new EndedOwner(source, end.type, null), value, owner.operation("End"));
        frame.emit(new Evaluate(call));
        return;
    }
    if (is<EndRange>(end)) {
        endRange(frame, source, end);
        return;
    }
    const owner = is<EndOffer>(end) ? end.value : end.binding;
    if (frame.claimed !== null && frame.claimed === owner.position) {
        return;
    }
    const index = frame.homes.local(owner);
    const type = source.body.binding(owner).type;
    const carrier = source.program.types.carrier(type);
    const home = frame.routine.variables[index].type;
    if (home.variable || home.optional || home.called || (home.block && !home.elementEnd.isEmpty())) {
        const held = frame.add(new Reference(index));
        const call = ended(frame, home, held);
        frame.emit(new Evaluate(call));
        return;
    }
    const release =
        carrier !== null && carrierBlock.same(carrier.kind)
            ? ".Free()"
            : frame.routine.variables[index].type.operation("End");
    const reference = frame.add(new Reference(index));
    const call = endOwner(frame, new EndedOwner(source, type, owner), reference, release);
    frame.emit(new Evaluate(call));
}

// The cleanup function of the author, for a type that has nothing else to end.
function endHook(
    frame: mut<Frame>,
    source: Source,
    end: EndValue,
    hook: InstanceId | Id<ExternalKey>,
    value: uint32,
): void {
    const root = end.value.root;
    const method = is<Id<ExternalKey>>(hook)
        ? hook.position
        : source.layout.shapes.table.routines.first(source.layout.shapes.selected.facts.bodies.instance(hook));
    const executor = is<Id<ExternalKey>>(hook)
        ? source.program.external(hook).rules.effects.needsExecutor
        : source.layout.shapes.table.routines.needsExecutor(method);
    let call = new Invoke(method, executor);
    call.native = is<Id<ExternalKey>>(hook);
    let receiver = value;
    if (!is<Id<ExternalKey>>(hook)) {
        const body = source.layout.shapes.body(method);
        const formal = body.signature.receiver;
        if (
            formal !== null &&
            storedInput(source.layout.shapes, body, formal, armType(source.layout.shapes, end.type))
        ) {
            let cell = "";
            if (is<BindingRef>(root) && rowCount(end.value.path) === 0) {
                const home = frame.homes.local(root);
                stableHome(frame, home);
                cell = frame.routine.variables[home].backing;
            }
            receiver = cell.isEmpty()
                ? frame.add(runtimeCall("Loan", [".Snapshot(", ")"], [value]))
                : frame.add(new Syntax([cell], []));
            frame.requests.runtime.addresses = true;
        }
    }
    call.arguments.push(new Child(receiver));
    call.modes.push(receiver === value ? "ref " : "");
    const code = frame.add(move(call));
    frame.emit(new Evaluate(code));
}

function endRange(frame: mut<Frame>, source: Source, end: EndRange): void {
    const list = frame.homes.local(end.source);
    const value = frame.add(new Reference(list));
    const range = eventAt(source.body, end.bounds);
    const check: borrow<Fault | BoundCheck | null> = range.check;
    if (!is<BoundCheck>(check)) {
        throw new Error("Missing detached range bounds");
    }
    const high = bound(frame, source, check.length);
    const low = bound(frame, source, check.index);
    const cursor = frame.temporary(new Type("uint"), indexRole.names(null));
    frame.emit(new Declare(cursor, high, false));
    const index = frame.add(new Reference(cursor));
    const more = frame.add(new Syntax(["", " > ", ""], [index, low]));
    const block = frame.routine.child();
    frame.routine.enter(block);
    const type = itemSlot(source.layout.shapes, frame.scopes, frame.routine.variables[list].type, end.element);
    const call =
        type.variable || type.optional
            ? frame.add(
                  new Syntax(
                      [
                          `global::Tsonic.Runtime.Transfer.End<${type.keyword}, ${type.itemRelease}>(ref `,
                          "[(int)--",
                          "])",
                      ],
                      [value, index],
                  ),
              )
            : frame.add(typedSyntax("", type.keyword, [".End(ref ", "[(int)--", "])"], [value, index]));
    frame.emit(new Evaluate(call));
    frame.routine.leave();
    frame.emit(new While(more, block, false));
}

// What a function or an implementation holds can need the executor of the caller for its own end.
class EndedOwner {
    readonly callable: boolean;
    readonly interface: boolean;
    readonly called: boolean;

    constructor(source: Source, type: TypeId, binding: BindingRef | null) {
        const kind = source.program.types.kind(type);
        this.callable = kind.same(kindCallable);
        this.interface = kind.same(kindInterface);
        this.called = !source.program.types.open(type)
            ? source.layout.shapes.selected.facts.needsExecutorRelease(type)
            : binding !== null &&
              source.layout.shapes.table.routines.definition(source.body.number).end(binding).executor;
    }
}

function endOwner(frame: mut<Frame>, owner: EndedOwner, value: uint32, release: string): uint32 {
    if (owner.callable) {
        const caller = owner.called ? `, ${frame.routine.caller})` : ")";
        return frame.add(runtimeCall("Callable", [".End(ref ", caller], [value]));
    }
    if (owner.interface && owner.called) {
        const run = ".Run(" + frame.routine.caller + ", ref ";
        return frame.add(runtimeCall("Work<global::Tsonic.Runtime.Binding>", [run, ")"], [value]));
    }
    return frame.add(new Syntax(["", release], [value]));
}

export function applyChanges(frame: mut<Frame>, source: Source, changes: List<Change>): void {
    let tests: (uint32 | null)[] = [];
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const unless = rowAt(changes, i).unless;
        if (unless === null) {
            tests.push(null);
        } else {
            const name = flag(frame, unless, false);
            const saved = frame.temporary(new Type("bool"), conditionRole.names(null));
            frame.emit(new Declare(saved, name, false));
            tests.push(saved);
        }
    }
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        const guard = change.guard;
        const target = frame.add(new Reference(frame.guards[`${guard.scope.position}.${guard.position}`]));
        const value = frame.add(new Syntax([change.value ? "true" : "false"], []));
        const test = tests[i];
        if (test !== null) {
            const block = frame.routine.child();
            const local = frame.add(new Reference(test));
            const take = frame.add(new Negated(new Child(local)));
            frame.routine.enter(block);
            frame.emit(new Assign(target, value, "="));
            frame.routine.leave();
            frame.emit(new If(take, block, null));
        } else {
            frame.emit(new Assign(target, value, "="));
        }
    }
}

export function flag(frame: mut<Frame>, guard: Guard, snapshot: boolean): uint32 {
    const key = `${guard.scope.position}.${guard.position}`;
    const saved = frame.samples.get(key);
    const home = snapshot && saved !== null ? saved : frame.guards[key];
    return frame.add(new Reference(home));
}

function bound(frame: mut<Frame>, source: Source, input: Location | ConstantId | MeasuredLength): uint32 {
    if (is<MeasuredLength>(input)) {
        return frame.add(new Reference(frame.homes.local(input.binding)));
    }
    if (is<Location>(input)) {
        return location(frame, source, input);
    }
    const value = constantOperand(source.layout.shapes, input);
    if (value === null) {
        throw new Error("Missing bound constant");
    }
    return frame.add(move(value));
}
