import {
    type StatementKind,
    Sequence,
    Evaluate,
    Declare,
    Destructure,
    PatternCheck,
    Store,
    Update,
    Split,
    Branch,
    Choose,
    Loop,
    Traversal,
    Cursor,
    Elements,
    Scalars,
    type Protocol,
    Producer,
    Protected,
    ReturnValue,
    ThrowValue,
    BreakLoop,
    ContinueLoop,
    CloseBody,
    Offer,
} from "../../core/bodies/statements.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { Point, StatementRef } from "../../core/bodies/structure.js";
import { is, type borrow, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Statement } from "./control/bodies.js";
import { type EntryOrder } from "./control/cleanup.js";
import { binding, points } from "./control/correspondence.js";
import type { Use, Suspension, ItemDelivery } from "./control/events.js";
import { access, arithmetic, events, operands, uses } from "./equivalence.js";

function label(a: string | null, b: string | null): boolean {
    return a === null ? b === null : b !== null && a === b;
}

function link(a: StatementRef | null, b: StatementRef | null): boolean {
    return a === null ? b === null : b !== null && a.position === b.position;
}

function destructure(a: Destructure<Use>, b: Destructure<Use>): boolean {
    if (
        !uses(a.source, b.source) ||
        !points(a.complete, b.complete) ||
        !binding(a.count, b.count) ||
        !binding(a.skipped, b.skipped) ||
        rowCount(a.parts) !== rowCount(b.parts)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.parts); i += 1) {
        const x = rowAt(a.parts, i);
        const y = rowAt(b.parts, i);
        if (
            (x.field === null ? y.field !== null : y.field === null || x.field !== y.field) ||
            x.rest !== y.rest ||
            !binding(x.binding, y.binding) ||
            !uses(x.selector, y.selector) ||
            !points(x.acquire, y.acquire)
        ) {
            return false;
        }
    }
    return true;
}

function choice(a: Choose<Use>, b: Choose<Use>): boolean {
    if (!uses(a.subject, b.subject) || !link(a.miss, b.miss) || rowCount(a.arms) !== rowCount(b.arms)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.arms); i += 1) {
        const x = rowAt(a.arms, i);
        const y = rowAt(b.arms, i);
        if (
            !operands(x.keys, y.keys) ||
            !uses(x.guard, y.guard) ||
            !points(x.decision, y.decision) ||
            !link(x.body, y.body)
        ) {
            return false;
        }
        const l: borrow<List<ConstantId> | null> = x.constants;
        const r: borrow<List<ConstantId> | null> = y.constants;
        if (l === null || r === null) {
            if (l !== null || r !== null) {
                return false;
            }
        } else {
            if (rowCount(l) !== rowCount(r)) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(l); j += 1) {
                if (!rowAt(l, j).same(rowAt(r, j))) {
                    return false;
                }
            }
        }
        const left: borrow<List<Point> | null> = x.labelPoints;
        const right: borrow<List<Point> | null> = y.labelPoints;
        if (left === null || right === null) {
            if (left !== null || right !== null) {
                return false;
            }
        } else {
            if (rowCount(left) !== rowCount(right)) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(left); j += 1) {
                if (!points(rowAt(left, j), rowAt(right, j))) {
                    return false;
                }
            }
        }
    }
    return true;
}

function protocol(a: Protocol<Use>, b: Protocol<Use>): boolean {
    if (is<Elements>(a)) {
        return is<Elements>(b) && binding(a.index, b.index);
    }
    if (is<Scalars>(a)) {
        return is<Scalars>(b) && binding(a.index, b.index);
    }
    // Producer delivery references the suspended producer's frame.
    if (is<Producer>(a)) {
        return false;
    }
    return is<Cursor<Use>>(b) && uses(a.advance, b.advance);
}

function store(a: Store<Use>, b: Store<Use>): boolean {
    const condition = a.condition;
    const other = b.condition;
    if (
        condition === null
            ? other !== null
            : other === null ||
              !points(condition.old, other.old) ||
              !points(condition.decision, other.decision) ||
              condition.when !== other.when ||
              condition.presence !== other.presence
    ) {
        return false;
    }
    const l = a.previous;
    const r = b.previous;
    return (
        (l === null ? r === null : r !== null && points(l.old, r.old) && binding(l.saved, r.saved)) &&
        uses(a.place, b.place) &&
        uses(a.value, b.value) &&
        points(a.install, b.install) &&
        points(a.replace, b.replace)
    );
}

function sequence(x: Sequence, y: Sequence): boolean {
    if (x.scope.position !== y.scope.position || rowCount(x.children) !== rowCount(y.children)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(x.children); i += 1) {
        if (!link(rowAt(x.children, i), rowAt(y.children, i))) {
            return false;
        }
    }
    return points(x.enter, y.enter) && points(x.fallthrough, y.fallthrough);
}

function pattern(x: PatternCheck<Use>, y: PatternCheck<Use>): boolean {
    if (x.index !== y.index || !uses(x.limit, y.limit) || !points(x.check, y.check)) {
        return false;
    }
    const l = x.delivery;
    const r = y.delivery;
    return l === null
        ? r === null
        : r !== null && binding(l.staged, r.staged) && binding(l.binding, r.binding) && points(l.acquire, r.acquire);
}

function update(x: Update<Use>, y: Update<Use>): boolean {
    return (
        uses(x.place, y.place) &&
        uses(x.right, y.right) &&
        arithmetic(x.operation, y.operation) &&
        binding(x.saved, y.saved) &&
        points(x.old, y.old) &&
        points(x.compute, y.compute) &&
        points(x.replace, y.replace) &&
        points(x.install, y.install)
    );
}

function loop(x: Loop<Use>, y: Loop<Use>): boolean {
    return (
        label(x.label, y.label) &&
        link(x.initial, y.initial) &&
        x.testAfterBody === y.testAfterBody &&
        uses(x.test, y.test) &&
        link(x.body, y.body) &&
        link(x.step, y.step) &&
        points(x.exhausted, y.exhausted) &&
        points(x.onContinue, y.onContinue) &&
        points(x.onBreak, y.onBreak)
    );
}

function traversal(x: Traversal<Use, Suspension, ItemDelivery>, y: Traversal<Use, Suspension, ItemDelivery>): boolean {
    if (x.waiting !== null || y.waiting !== null) {
        return false;
    }
    return (
        label(x.label, y.label) &&
        uses(x.source, y.source) &&
        protocol(x.protocol, y.protocol) &&
        points(x.request, y.request) &&
        binding(x.item, y.item) &&
        x.deliver.sourceUnchanged === y.deliver.sourceUnchanged &&
        points(x.deliver.point, y.deliver.point) &&
        access(x.deliver.access, y.deliver.access) &&
        link(x.body, y.body) &&
        points(x.onContinue, y.onContinue) &&
        points(x.onBreak, y.onBreak) &&
        points(x.exhausted, y.exhausted) &&
        uses(x.close, y.close)
    );
}

function protection(x: Protected, y: Protected): boolean {
    if (
        !link(x.body, y.body) ||
        !link(x.finalizer, y.finalizer) ||
        x.offers.body !== y.offers.body ||
        x.offers.handler !== y.offers.handler ||
        !points(x.after, y.after)
    ) {
        return false;
    }
    const l = x.handler;
    const r = y.handler;
    return l === null ? r === null : r !== null && binding(l.error, r.error) && link(l.body, r.body);
}

function split(x: Split<Use>, y: Split<Use>): boolean {
    return (
        uses(x.source, y.source) &&
        uses(x.at, y.at) &&
        binding(x.left, y.left) &&
        binding(x.right, y.right) &&
        x.mode.same(y.mode) &&
        points(x.begin, y.begin) &&
        points(x.end, y.end)
    );
}

export function statement(a: Statement, b: Statement, first: TypeId, second: TypeId, order: EntryOrder): boolean {
    // A constructor's implicit return belongs to the enclosing sequence.
    if (a.reachable !== b.reachable || !events(a.events, b.events, first, second, order)) {
        return false;
    }
    const count = a.counted;
    const next = b.counted;
    if (
        count === null
            ? next !== null
            : next === null ||
              count.step !== next.step ||
              !binding(count.counter, next.counter) ||
              count.start.position !== next.start.position ||
              count.end.position !== next.end.position
    ) {
        return false;
    }
    const x: borrow<StatementKind<Use, Suspension, ItemDelivery>> = a.kind;
    const y: borrow<StatementKind<Use, Suspension, ItemDelivery>> = b.kind;
    if (is<Sequence>(x)) {
        return is<Sequence>(y) && sequence(x, y);
    }
    if (is<Evaluate<Use>>(x)) {
        return is<Evaluate<Use>>(y) && uses(x.value, y.value);
    }
    if (is<Declare<Use>>(x)) {
        return (
            is<Declare<Use>>(y) &&
            binding(x.binding, y.binding) &&
            uses(x.initial, y.initial) &&
            points(x.complete, y.complete)
        );
    }
    if (is<Destructure<Use>>(x)) {
        return is<Destructure<Use>>(y) && destructure(x, y);
    }
    if (is<PatternCheck<Use>>(x)) {
        return is<PatternCheck<Use>>(y) && pattern(x, y);
    }
    if (is<Store<Use>>(x)) {
        return is<Store<Use>>(y) && store(x, y);
    }
    if (is<Update<Use>>(x)) {
        return is<Update<Use>>(y) && update(x, y);
    }
    if (is<Split<Use>>(x)) {
        return is<Split<Use>>(y) && split(x, y);
    }
    if (is<Branch<Use>>(x)) {
        return is<Branch<Use>>(y) && uses(x.test, y.test) && link(x.yes, y.yes) && link(x.no, y.no);
    }
    if (is<Choose<Use>>(x)) {
        return is<Choose<Use>>(y) && choice(x, y);
    }
    if (is<Loop<Use>>(x)) {
        return is<Loop<Use>>(y) && loop(x, y);
    }
    if (is<Traversal<Use, Suspension, ItemDelivery>>(x)) {
        return is<Traversal<Use, Suspension, ItemDelivery>>(y) && traversal(x, y);
    }
    if (is<Protected>(x)) {
        return is<Protected>(y) && protection(x, y);
    }
    if (is<ReturnValue<Use>>(x)) {
        return (
            is<ReturnValue<Use>>(y) &&
            uses(x.value, y.value) &&
            points(x.install, y.install) &&
            points(x.leave, y.leave)
        );
    }
    if (is<BreakLoop>(x)) {
        return is<BreakLoop>(y) && link(x.loop, y.loop) && points(x.leave, y.leave);
    }
    if (is<ContinueLoop>(x)) {
        return is<ContinueLoop>(y) && link(x.loop, y.loop) && points(x.leave, y.leave);
    }
    if (is<CloseBody>(x)) {
        return is<CloseBody>(y) && points(x.leave, y.leave);
    }
    // Offer has a resumption frame and a consumer delivery.
    if (is<Offer<Use, Suspension>>(x)) {
        return false;
    }
    const raised: borrow<ThrowValue<Use>> = x;
    return is<ThrowValue<Use>>(y) && uses(raised.error, y.error) && points(raised.leave, y.leave);
}
