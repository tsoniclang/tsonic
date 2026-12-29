import { Access, place } from "../values/place.js";
import type { Branch } from "@program/reads/chain";
import type { TypeRow } from "@types/rows/type-rows";
import { TextConstant } from "@core/storage/constant";
import type { Outline } from "@program/rows/outline";
import {
    type ActionId,
    type Context,
    Empty,
    EnterBody,
    FailedEnd,
    Possible,
    Replace,
    type StartId,
    Start,
    Suspend,
} from "@core/bodies/release";
import { Advance, Element, Entry, Loop, Produce, Scalar, Scope } from "@core/operations/control";
import type { Program } from "@program/rows/program";
import { pointer } from "../../layout/loan.js";
import { Address, Builtin, type Expression, Method } from "../../tree/expression.js";
import { Traversal } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayLeft } from "@core/bodies/edge";
import type { Verified } from "@core/bodies/verified";
import { Id } from "@base/identity/id";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { Error, is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { IdList } from "@base/identity/list";

// Keep the original ids. In particular an empty block has an occurrence id,
// even if the operation run is identical to another empty block.
export function starts(code: Verified, op: OperationId, way: EdgeWay | null): IdList<Start> {
    let ids = new IdList<Start>();
    const run = code.starts(op);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const site = code.start(id).site;
        if (way === null ? !is<Suspend>(site) : !is<Edge>(site) || !site.way.same(way)) {
            continue;
        }
        if (is<Possible>(code.answer(id))) {
            ids.append(id);
        }
    }
    return move(ids);
}

// Replace has a separate route even for a first store. Only its Install
// consumes the held input. An impossible context has no occupancy.
export function replacements(code: Verified, op: OperationId): IdList<Start> {
    let ids = new IdList<Start>();
    const run = code.starts(op);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        if (is<Replace>(code.start(id).site) && is<Possible>(code.answer(id))) {
            ids.append(id);
        }
    }
    if (ids.count() === 0) {
        throw new Error("Missing checked Replace");
    }
    return move(ids);
}

export function boundary(code: Verified, scope: ScopeId, block: uint32 | null): IdList<Start> {
    let ids = new IdList<Start>();
    const run = code.boundaries(scope);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const site = code.start(id).site;
        if (block === null ? !is<EnterBody>(site) : !is<Empty>(site) || site.block.position !== block) {
            continue;
        }
        if (is<Possible>(code.answer(id))) {
            ids.append(id);
        }
    }
    return move(ids);
}

export function failedEnd(code: Verified, action: ActionId, context: Start | Context): StartId {
    const edge = is<Start>(context) ? context.site : null;
    const waiting = is<Start>(context) ? context.waiting : context.waiting;
    const closing = is<Start>(context) ? context.closing : context.closing;
    const run = code.boundaries(code.action(action).scope);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const start = code.start(id);
        const site = start.site;
        if (!is<FailedEnd>(site) || !site.action.same(action)) {
            continue;
        }
        const w = start.waiting;
        let c = start.closing;
        if (waiting === null ? w !== null : w === null || !waiting.same(w)) {
            continue;
        }
        // The closed edge enters a new extent before it ends outstanding
        // work. FailedEnd names that active extent, including on a later end.
        if (is<Edge>(edge) && edge.way.same(wayClosed)) {
            if (c === null) {
                continue;
            }
            const active = code.closing(c);
            if (!active.point.same(edge.operation)) {
                continue;
            }
            c = active.outer;
        }
        if (closing === null ? c !== null : c === null || !closing.same(c)) {
            continue;
        }
        return id;
    }
    throw new Error("Missing checked FailedEnd context");
}

// The request identifies the operation, including for nested loops. Keep
// the iterator separate from the visible position used by place reads.
export function traversal(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    loop: OperationId,
): Traversal | null {
    const request = code.request(loop);
    if (request === null) {
        return null;
    }
    const row = code.body.row(request).operation;
    if (!is<Advance>(row)) {
        throw new Error("Expected checked Advance");
    }
    const item = row.item;
    if (is<Produce>(item)) {
        return null;
    }
    const slot = code.body.slot(row.source);
    const name = frame.name(row.source);
    let source = tree.read(name);
    if (tree.bindings.at(name).manual) {
        source = tree.dereference(source);
    }
    if (!tree.isReference(source)) {
        if (pointer(program, slot.type, slot.content, frame.layout)) {
            source = tree.dereference(source);
        }
        source = tree.expressions.add(new Address(source, false, true));
    }
    if (is<Entry>(item)) {
        let args = new IdList<Expression>();
        args.append(source);
        const run = tree.expressions.run(args);
        return new Traversal(
            request.position,
            tree.expressions.add(new Builtin("tsonic_runtime::map::entries", run, false)),
        );
    }
    if (is<Scalar>(item)) {
        const text = tree.expressions.add(new Method(source, "as_str"));
        return new Traversal(request.position, tree.expressions.add(new Method(text, "chars")));
    }
    if (!is<Element>(item)) {
        throw new Error("Expected checked element traversal");
    }
    const items = tree.expressions.add(new Method(source, "iter"));
    return new Traversal(request.position, tree.expressions.add(new Method(items, "enumerate")));
}

// The checked actions still run. Only a destination at the natural end
// of this body needs no jump. An intervening arm may have a rejoin.
export function fallsThrough(code: Verified, frame: Frame, start: Start | Context | null, label: uint32): boolean {
    if (start === null || !is<Start>(start)) {
        return false;
    }
    const site = start.site;
    const outline: borrow<Outline> = frame.uses.stays.outline;
    let block: uint32 = 0;
    if (is<Empty>(site)) {
        block = site.block.position;
    } else if (is<Edge>(site) && (site.way.same(wayCompleted) || site.way.same(wayLeft))) {
        const spot = outline.spot(site.operation);
        if (spot.position + 1 !== outline.size(spot.block)) {
            return false;
        }
        block = spot.block;
    } else {
        return false;
    }
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        const op = code.body.row(owner).operation;
        if (is<Loop>(op)) {
            return op.mark.position === label && outline.inside(owner) === block && code.request(owner) === null;
        }
        if (!is<Scope>(op)) {
            return false;
        }
        const spot = outline.spot(owner);
        if (spot.position + 1 !== outline.size(spot.block)) {
            return false;
        }
        block = spot.block;
    }
    return false;
}

export function subject(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    arm: Branch,
): Id<Expression> | null {
    const value = place(tree, frame, program, code, new Access(arm.value, false, false));
    if (value === null) {
        return null;
    }
    const key = arm.key;
    if (is<Id<TypeRow>>(key)) {
        return tree.expressions.add(new Address(value, false, true));
    }
    if (is<TextConstant>(program.value(key))) {
        return tree.expressions.add(new Method(value, "as_str"));
    }
    return value;
}
