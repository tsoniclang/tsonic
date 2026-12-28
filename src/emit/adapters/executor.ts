// Lowering §§22.3–5. One cell per executor and nominal payload type.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { decimal } from "../../platform/format.js";
import { runtimeEndprogram, runtimeFailure, runtimeLoop, runtimeMakefailure, runtimePublishthread, runtimeState, runtimeThreadstate } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Specialize } from "../../tree/expression.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { Assign, Handler, If, Inferred, Protect, Raise, Return, type Statement } from "../../tree/statement.js";
import { conventionOwn, Outcome, Parameter, type Type } from "../../tree/type.js";
import { negated } from "../control/control.js";
import { type ExpressionId, integer, invoke0, invoke1, invoke2, load, member, method0, method1,
    reference, take, text, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending, Endings } from "../releases/ending.js";
import { add, call } from "../releases/stepped.js";
import { slotType, storedClaim, typeOf1, valueType } from "../types/typing.js";
import { sharedOwner } from "../values/shared.js";
import { runtimeCall2 } from "./apply.js";

// Constants, native library states and slots, then the callback table. The program assigns
// the number once. The loop allocates its own instance only on first use.
export function executorState(link: mut<Link>, loop: ExpressionId, position: uint32, type: Id<Type>): ExpressionId {
    const number = integer(link.tree, link.layout.bits.behind() + position);
    let types = new IdList<Type>();
    types.append(type);
    const run = link.tree.types.run(types);
    const maker = link.runtime(runtimeState);
    const callee = link.tree.expressions.add(new Specialize(maker, run));
    const pointer = invoke2(link.tree, callee, loop, number);
    return load(link.tree, pointer, true);
}

class Slot {
    readonly state: ExpressionId;
    readonly current: ExpressionId;
    readonly cell: ExpressionId;
    readonly content: ExpressionId;
    readonly wrapper: ExpressionId | null;

    readonly prepare: Inferred | null;
    readonly publish: ExpressionId | null;

    constructor(link: mut<Link>, loop: ExpressionId, shared: TypeId, threadPlace: ExpressionId | null) {
        const payload = link.program.types.argument(shared, 0);
        const owner = valueType(link, shared);
        const inner = typeOf1(link, intrinsicOptional, owner);
        const stored = storedClaim(link, payload) ? slotType(link, payload) : null;
        const outer = typeOf1(link, intrinsicOptional, stored ?? inner);
        let state: ExpressionId;
        if (threadPlace === null) {
            const position = link.names.functions.state("@slot", decimal(payload.position));
            state = executorState(link, loop, position, outer);
            this.prepare = null;
            this.publish = null;
        } else {
            const number = integer(link.tree, payload.position);
            let types = new IdList<Type>();
            types.append(outer);
            const run = link.tree.types.run(types);
            const maker = link.runtime(runtimeThreadstate);
            const callee = link.tree.expressions.add(new Specialize(maker, run));
            const pointer = invoke2(link.tree, callee, number, threadPlace);
            const held = link.tree.bindings.add(new Binding("thread_cell"));
            this.prepare = new Inferred(held, pointer, false);
            const address = reference(link.tree, held);
            state = load(link.tree, address, true);
            const publish = link.runtime(runtimePublishthread);
            const finish = reference(link.tree, publish);
            this.publish = invoke1(link.tree, finish, number);
        }
        const slot = method0(link.tree, state, "value");
        const current = stored === null ? slot : member(link.tree, slot, "item");
        this.state = state;
        this.current = current;
        this.content = typeValue(link.tree, inner);
        this.cell = typeValue(link.tree, outer);
        this.wrapper = stored === null ? null : typeValue(link.tree, stored);
    }

    mark(link: mut<Link>): Assign {
        const none = invoke0(link.tree, this.content);
        const wrapper = this.wrapper;
        const initial = wrapper === null ? none : invoke1(link.tree, wrapper, none);
        const marker = invoke1(link.tree, this.cell, initial);
        return new Assign(this.state, marker);
    }
}

export function executorSlot(link: mut<Link>, id: ExternalId, loop: ExpressionId, factory: ExpressionId, place: ExpressionId, body: mut<IdList<Statement>>): void {
    const signature = link.program.external(id).signature;
    const creator = link.program.input(link.program.at(signature.inputs, 0)).type;
    const role = link.program.external(id).rules.effects.runtime;
    const thread = role !== null && role === "thread.slot";
    const slot = new Slot(link, loop, signature.result, thread ? place : null);
    const current = slot.current;
    const state = slot.state;
    const item = method0(link.tree, current, "value");

    let hit = new IdList<Statement>();
    let cycle = new IdList<Statement>();
    const reason = text(link.tree, thread ? "Recursive thread slot initialization" : "Recursive executor slot initialization");
    const recursive = runtimeCall2(link, runtimeMakefailure, reason, place);
    add(link, cycle, new Raise(recursive));
    const invalid = negated(link.tree, current);
    const reject = link.tree.block(cycle);
    add(link, hit, new If(invalid, reject, null));
    const copy = method0(link.tree, item, "copy");
    add(link, hit, new Return(copy));

    let action = new IdList<Statement>();
    const prepare = slot.prepare;
    if (prepare !== null) add(link, action, prepare);
    const found = link.tree.block(hit);
    add(link, action, new If(state, found, null));
    const marker = slot.mark(link);
    add(link, action, marker);

    // The factory can reenter the same loop. Finish evaluating it before looking up the cell again.
    let create = new IdList<Statement>();
    const made = link.layout.valueLooped(creator) ? method1(link.tree, factory, "call", loop) : method0(link.tree, factory, "call");
    const shared = sharedOwner(link, signature.result, made);
    const first = link.tree.bindings.add(new Binding("created"));
    add(link, create, new Inferred(first, shared, false));
    const binding = reference(link.tree, first);
    const transferred = take(link.tree, binding);
    const ready = invoke1(link.tree, slot.content, transferred);
    const wrapper = slot.wrapper;
    if (wrapper === null) add(link, create, new Assign(current, ready));
    else {
        const wrapped = invoke1(link.tree, wrapper, ready);
        const filled = invoke1(link.tree, slot.cell, wrapped);
        add(link, create, new Assign(state, filled));
    }

    const publish = slot.publish;
    if (publish !== null) call(link, create, publish);
    let reset = new IdList<Statement>();
    const empty = invoke0(link.tree, slot.cell);
    add(link, reset, new Assign(state, empty));
    const failure = link.tree.bindings.add(new Binding("failure"));
    const error = reference(link.tree, failure);
    const moved = take(link.tree, error);
    add(link, reset, new Raise(moved));
    const started = link.tree.block(create);
    const rollback = link.tree.block(reset);
    add(link, action, new Protect(started, new Handler(failure, rollback), null));
    add(link, action, new Return(copy));
    if (!link.layout.releasing.has(creator)) {
        for (let i: uint32 = 0; i < action.count(); i += 1) body.append(action.at(i));
        return;
    }
    let cleanup = new IdList<Statement>();
    const consumed = take(link.tree, factory);
    const release = ending(link, creator, consumed, loop);
    add(link, cleanup, release);
    const run = link.tree.block(action);
    const finish = link.tree.block(cleanup);
    add(link, body, new Protect(run, null, finish));
}

// A closed slot keeps its marker. A destructor can read a not-yet-retired
// slot, but cannot install a second owner after this step.
function retire(link: mut<Link>, loop: ExpressionId, shared: TypeId): If {
    const slot = new Slot(link, loop, shared, null);
    let missing = new IdList<Statement>();
    const marker = slot.mark(link);
    add(link, missing, marker);
    let ready = new IdList<Statement>();
    const owner = link.tree.bindings.add(new Binding("retiring"));
    const extracted = method0(link.tree, slot.current, "take");
    add(link, ready, new Inferred(owner, extracted, false));
    const local = reference(link.tree, owner);
    const moved = take(link.tree, local);
    const release = ending(link, shared, moved, loop);
    add(link, ready, release);
    const present = link.tree.block(ready);
    let found = new IdList<Statement>();
    add(link, found, new If(slot.current, present, null));
    const absent = link.tree.block(missing);
    const filled = link.tree.block(found);
    return new If(slot.state, filled, absent);
}

export const endLoopName = "endloop";

// Match endprogram's two exits. Only the generated caller knows the
// closed types and the release plan of each selected executor slot.
export function writeExecutorEnd(link: mut<Link>): void {
    let inputs = new IdList<Parameter>();
    const name = link.tree.bindings.add(new Binding("loop"));
    const type = link.runtimeType(runtimeLoop);
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, name, type)));
    const loop = reference(link.tree, name);
    const previous = link.tree.bindings.add(new Binding("previous"));
    const failure = link.runtimeType(runtimeFailure);
    const optional = typeOf1(link, intrinsicOptional, failure);
    let parameter = new Parameter(conventionOwn, previous, optional);
    parameter.defaultNone = true;
    inputs.append(link.tree.parameters.add(parameter));
    const pending = reference(link.tree, previous);

    let ends = new Endings();
    let raises = false;
    for (let i = link.names.retiring.count(); i > 0; i -= 1) {
        const shared = link.names.retiring.at(i - 1);
        const action = retire(link, loop, shared);
        const fails = link.layout.releasing.throws(shared);
        ends.add(link, action, fails);
        if (fails) raises = true;
    }
    let body = new IdList<Statement>();
    const statements = ends.finish(link);
    if (raises) {
        const error = link.tree.bindings.add(new Binding("failure"));
        const caught = reference(link.tree, error);
        const moved = take(link.tree, caught);
        let replace = new IdList<Statement>();
        add(link, replace, new Assign(pending, moved));
        const run = link.tree.block(statements);
        const handler = link.tree.block(replace);
        add(link, body, new Protect(run, new Handler(error, handler), null));
    } else {
        for (let i: uint32 = 0; i < statements.count(); i += 1) body.append(statements.at(i));
    }
    const consumed = take(link.tree, loop);
    const report = take(link.tree, pending);
    const end = runtimeCall2(link, runtimeEndprogram, consumed, report);
    call(link, body, end);
    const binding = link.tree.bindings.add(new Binding(endLoopName));
    const parameters = link.tree.parameters.run(inputs);
    const block = link.tree.block(body);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(null, null), block, false, null)));
}
