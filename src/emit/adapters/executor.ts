// Lowering §22.3. One cell per executor and nominal payload type.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import { decimal } from "../../platform/format.js";
import { runtimeMakefailure, runtimeState } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Specialize } from "../../tree/expression.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { Assign, Handler, If, Inferred, Protect, Raise, Return, type Statement } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { negated } from "../control/control.js";
import { type ExpressionId, integer, invoke0, invoke1, invoke2, load, member, method0, method1,
    reference, take, text, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending } from "../releases/ending.js";
import { add } from "../releases/stepped.js";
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

export function executorSlot(link: mut<Link>, id: ExternalId, loop: ExpressionId, factory: ExpressionId, place: ExpressionId, body: mut<IdList<Statement>>): void {
    const signature = link.program.external(id).signature;
    const creator = link.program.input(link.program.at(signature.inputs, 0)).type;
    const payload = link.program.types.argument(signature.result, 0);
    const position = link.names.functions.state("@slot", decimal(payload.position));
    const owner = valueType(link, signature.result);
    const inner = typeOf1(link, intrinsicOptional, owner);
    const stored = storedClaim(link, payload) ? slotType(link, payload) : null;
    const outer = typeOf1(link, intrinsicOptional, stored ?? inner);
    const state = executorState(link, loop, position, outer);
    const slot = method0(link.tree, state, "value");
    const current = stored === null ? slot : member(link.tree, slot, "item");
    const item = method0(link.tree, current, "value");

    let hit = new IdList<Statement>();
    let cycle = new IdList<Statement>();
    const reason = text(link.tree, "Recursive executor slot initialization");
    const recursive = runtimeCall2(link, runtimeMakefailure, reason, place);
    add(link, cycle, new Raise(recursive));
    const invalid = negated(link.tree, current);
    const reject = link.tree.block(cycle);
    add(link, hit, new If(invalid, reject, null));
    const copy = method0(link.tree, item, "copy");
    add(link, hit, new Return(copy));

    let action = new IdList<Statement>();
    const found = link.tree.block(hit);
    add(link, action, new If(state, found, null));
    const content = typeValue(link.tree, inner);
    const cell = typeValue(link.tree, outer);
    const none = invoke0(link.tree, content);
    const wrapper = stored === null ? null : typeValue(link.tree, stored);
    const initial = wrapper === null ? none : invoke1(link.tree, wrapper, none);
    const marker = invoke1(link.tree, cell, initial);
    add(link, action, new Assign(state, marker));

    // The factory can reenter the same loop. Finish evaluating it before looking up the cell again.
    let create = new IdList<Statement>();
    const made = link.layout.valueLooped(creator) ? method1(link.tree, factory, "call", loop) : method0(link.tree, factory, "call");
    const shared = sharedOwner(link, signature.result, made);
    const first = link.tree.bindings.add(new Binding("created"));
    add(link, create, new Inferred(first, shared, false));
    const binding = reference(link.tree, first);
    const transferred = take(link.tree, binding);
    const ready = invoke1(link.tree, content, transferred);
    if (wrapper === null) add(link, create, new Assign(current, ready));
    else {
        const wrapped = invoke1(link.tree, wrapper, ready);
        const filled = invoke1(link.tree, cell, wrapped);
        add(link, create, new Assign(state, filled));
    }

    let reset = new IdList<Statement>();
    const empty = invoke0(link.tree, cell);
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
