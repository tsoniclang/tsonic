import {
    type Phase,
    Enter,
    SelectPlace,
    Observe,
    Check,
    Convert,
    Acquire,
    Activate,
    Handoff,
    Invoke,
    Install,
    Test,
    Request,
    Deliver,
    Suspend,
    Resume,
    Close,
    Leave,
    Complete,
    ProofOnly,
} from "../../core/bodies/structure.js";
import { is, type borrow, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount, type List } from "../../platform/list.js";
import type { Fault, NumericOperation } from "../../types/domains/operators.js";
import { sameTypeId, type TypeId } from "../../types/rows/type-rows.js";
import { sameSite, location, components } from "./control/cleanup.js";
import { binding, points, sameArrival, sameArrivals, samePending, samePoints } from "./correspondence.js";
import type { SourceSite } from "../rows/program.js";
import {
    type Access,
    type Activation,
    AlwaysCheck,
    BoundCheck,
    type Context,
    ContinueHere,
    CopyValue,
    Deferred,
    type Departure,
    type Event,
    Finish,
    Immediate,
    Impossible,
    Lend,
    type Location,
    MeasuredLength,
    MoveValue,
    type Outcome,
    Outcomes,
    Path,
    Proven,
    Raise,
    ReturnResult,
    SelectOnly,
    Simultaneous,
    type Support,
    TestOnly,
    type Use,
} from "./control/events.js";
import { Id } from "../../base/identity/id.js";
import type { Constant } from "../../core/storage/constant.js";

export function support(a: List<Support>, b: List<Support>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        const x = rowAt(a, i);
        const y = rowAt(b, i);
        if (
            !x.rights.same(y.rights) ||
            x.last !== y.last ||
            x.reborrow !== y.reborrow ||
            !components(x.part, y.part) ||
            !location(x.backing, y.backing)
        ) {
            return false;
        }
    }
    return true;
}

function activation(a: Activation | null, b: Activation | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    if (is<Immediate>(a)) {
        return is<Immediate>(b);
    }
    if (is<Deferred>(a)) {
        return is<Deferred>(b) && a.child.position === b.child.position;
    }
    if (!is<Simultaneous>(b) || rowCount(a.children) !== rowCount(b.children)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.children); i += 1) {
        if (rowAt(a.children, i).position !== rowAt(b.children, i).position) {
            return false;
        }
    }
    return true;
}

export function access(a: Access, b: Access): boolean {
    return (
        (is<CopyValue>(a) && is<CopyValue>(b)) ||
        (is<MoveValue>(a) && is<MoveValue>(b)) ||
        (is<Lend>(a) && is<Lend>(b)) ||
        (is<SelectOnly>(a) && is<SelectOnly>(b))
    );
}

export function uses(a: Use | null, b: Use | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    if (rowCount(a.selectors) !== rowCount(b.selectors)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.selectors); i += 1) {
        if (!binding(rowAt(a.selectors, i), rowAt(b.selectors, i))) {
            return false;
        }
    }
    return (
        a.expression.position === b.expression.position &&
        a.mode.same(b.mode) &&
        access(a.access, b.access) &&
        location(a.place, b.place) &&
        points(a.observe, b.observe) &&
        binding(a.save, b.save) &&
        a.sourceUnchanged === b.sourceUnchanged &&
        support(a.support, b.support) &&
        a.separated === null &&
        b.separated === null &&
        location(a.wholeBacking, b.wholeBacking) &&
        activation(a.activation, b.activation) &&
        a.literalLoanEscapes === b.literalLoanEscapes &&
        a.discarded === b.discarded &&
        a.last === b.last &&
        points(a.handoff, b.handoff) &&
        points(a.decision, b.decision) &&
        points(a.convert, b.convert)
    );
}

export function operands(a: List<Use>, b: List<Use>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        if (!uses(rowAt(a, i), rowAt(b, i))) {
            return false;
        }
    }
    return true;
}

export function arithmetic(a: NumericOperation, b: NumericOperation): boolean {
    return a.operator.same(b.operator) && a.domain.same(b.domain) && a.policy.same(b.policy);
}

function site(a: SourceSite | null, b: SourceSite | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    return sameSite(a, b);
}

// The finally blocks that still wait, and the closing points, where two bodies reach the same place.
function context(a: Context, b: Context): boolean {
    if (!samePoints(a.closing, b.closing) || rowCount(a.waiting) !== rowCount(b.waiting)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.waiting); i += 1) {
        const x = rowAt(a.waiting, i);
        const y = rowAt(b.waiting, i);
        if (
            !points(x.protect, y.protect) ||
            !samePending(x.pending, y.pending) ||
            !sameArrivals(x.resume, y.resume) ||
            !samePoints(x.closing, y.closing)
        ) {
            return false;
        }
    }
    return true;
}

// Where control goes. What it ends on the way follows from the types at these places.
function departure(a: Departure, b: Departure): boolean {
    if (
        rowCount(a.crossed) !== rowCount(b.crossed) ||
        !samePending(a.pending, b.pending) ||
        !sameArrival(a.arrival, b.arrival) ||
        !sameArrivals(a.continuation, b.continuation) ||
        !context(a.context, b.context)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.crossed); i += 1) {
        if (rowAt(a.crossed, i).position !== rowAt(b.crossed, i).position) {
            return false;
        }
    }
    return true;
}

function outcome(a: Outcome | null, b: Outcome | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    if (is<Impossible>(a)) {
        return is<Impossible>(b);
    }
    if (is<ContinueHere>(a)) {
        return is<ContinueHere>(b) && points(a.next, b.next);
    }
    return is<Path>(b) && site(a.fault, b.fault) && departure(a.transfer, b.transfer);
}

// Whether an error leaves the function without reaching a handler or a finally block.
function escapes(row: Outcome): boolean {
    if (!is<Path>(row)) {
        return false;
    }
    const transfer: borrow<Departure> = row.transfer;
    return (
        is<Raise>(transfer.pending.reason) &&
        is<Finish>(transfer.arrival) &&
        rowCount(transfer.continuation) === 0 &&
        rowCount(transfer.context.waiting) === 0 &&
        rowCount(transfer.context.closing) === 0
    );
}

// Only the function that a requirement selects can fail in one body and not in the other.
function failure(a: Outcome | null, b: Outcome | null, requirement: boolean): boolean {
    if (requirement && a !== null && b === null) {
        return escapes(a);
    }
    if (requirement && b !== null && a === null) {
        return escapes(b);
    }
    return outcome(a, b);
}

// What the result of both bodies is, and whether a requirement selects the called function.
export class Pairing implements ImplicitlyCopyable {
    readonly first: TypeId | null;
    readonly second: TypeId | null;
    readonly requirement: boolean;

    constructor(first: TypeId | null, second: TypeId | null, requirement: boolean) {
        this.first = first;
        this.second = second;
        this.requirement = requirement;
    }
}

// A place inside a finally block has one row of outcomes for each way into the block.
function everyOutcome(a: Event, b: Event, pairing: Pairing): boolean {
    const u: borrow<Outcomes | List<Outcomes>> = a.outcomes;
    const v: borrow<Outcomes | List<Outcomes>> = b.outcomes;
    if (is<Outcomes>(u)) {
        return is<Outcomes>(v) && outcomes(u, v, pairing);
    }
    if (is<Outcomes>(v) || rowCount(u) !== rowCount(v)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(u); i += 1) {
        if (!outcomes(rowAt(u, i), rowAt(v, i), pairing)) {
            return false;
        }
    }
    return true;
}

function outcomes(a: Outcomes, b: Outcomes, pairing: Pairing): boolean {
    const first = pairing.first;
    const second = pairing.second;
    // Only a return can deliver its checked result in this subset. The caller
    // has already compared both result types with their parameters restored.
    if (a.delivered !== null || b.delivered !== null) {
        const left: borrow<Outcome | null> = a.left;
        const right: borrow<Outcome | null> = b.left;
        if (
            !is<Path>(left) ||
            !is<Path>(right) ||
            !is<ReturnResult>(left.transfer.pending.reason) ||
            !is<ReturnResult>(right.transfer.pending.reason)
        ) {
            return false;
        }
        if (first === null || second === null || !sameTypeId(a.delivered, first) || !sameTypeId(b.delivered, second)) {
            return false;
        }
    }
    return (
        context(a.context, b.context) &&
        a.completesReceiver === b.completesReceiver &&
        a.conditionalReceiver === b.conditionalReceiver &&
        outcome(a.completed, b.completed) &&
        failure(a.failed, b.failed, pairing.requirement) &&
        outcome(a.left, b.left) &&
        outcome(a.yes, b.yes) &&
        outcome(a.no, b.no) &&
        outcome(a.exhausted, b.exhausted) &&
        outcome(a.closed, b.closed)
    );
}

function bounds(a: BoundCheck, b: BoundCheck): boolean {
    const x: borrow<Location | Id<Constant>> = a.index;
    const y: borrow<Location | Id<Constant>> = b.index;
    if (is<Id<Constant>>(x) ? !is<Id<Constant>>(y) || !x.same(y) : is<Id<Constant>>(y) || !location(x, y)) {
        return false;
    }
    const p = a.policy;
    const q = b.policy;
    if (
        a.inclusive !== b.inclusive ||
        !(
            (is<Proven>(p) && is<Proven>(q)) ||
            (is<AlwaysCheck>(p) && is<AlwaysCheck>(q)) ||
            (is<TestOnly>(p) && is<TestOnly>(q))
        )
    ) {
        return false;
    }
    const m: borrow<Location | Id<Constant> | MeasuredLength> = a.length;
    const n: borrow<Location | Id<Constant> | MeasuredLength> = b.length;
    if (is<MeasuredLength>(m)) {
        return (
            is<MeasuredLength>(n) &&
            binding(m.binding, n.binding) &&
            points(m.at, n.at) &&
            m.base.position === n.base.position
        );
    }
    if (is<Id<Constant>>(m)) {
        return is<Id<Constant>>(n) && m.same(n);
    }
    return !is<MeasuredLength | Id<Constant>>(n) && location(m, n);
}

function phase(a: Phase, b: Phase): boolean {
    return (
        (is<Enter>(a) && is<Enter>(b)) ||
        (is<SelectPlace>(a) && is<SelectPlace>(b)) ||
        (is<Observe>(a) && is<Observe>(b)) ||
        (is<Check>(a) && is<Check>(b)) ||
        (is<Convert>(a) && is<Convert>(b)) ||
        (is<Acquire>(a) && is<Acquire>(b)) ||
        (is<Activate>(a) && is<Activate>(b)) ||
        (is<Handoff>(a) && is<Handoff>(b)) ||
        (is<Invoke>(a) && is<Invoke>(b)) ||
        (is<Install>(a) && is<Install>(b)) ||
        (is<Test>(a) && is<Test>(b)) ||
        (is<Request>(a) && is<Request>(b)) ||
        (is<Deliver>(a) && is<Deliver>(b)) ||
        (is<Suspend>(a) && is<Suspend>(b)) ||
        (is<Resume>(a) && is<Resume>(b)) ||
        (is<Close>(a) && is<Close>(b)) ||
        (is<Leave>(a) && is<Leave>(b)) ||
        (is<Complete>(a) && is<Complete>(b)) ||
        (is<ProofOnly>(a) && is<ProofOnly>(b))
    );
}

export function events(a: List<Event>, b: List<Event>, pairing: Pairing): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        const x = rowAt(a, i);
        const y = rowAt(b, i);
        if (
            x.reachable !== y.reachable ||
            x.priorWrite !== y.priorWrite ||
            !phase(x.phase, y.phase) ||
            !site(x.site, y.site) ||
            !points(x.point, y.point) ||
            x.frameOccupancy !== null ||
            y.frameOccupancy !== null ||
            x.resumesWaiting !== y.resumesWaiting ||
            rowCount(x.separations) !== 0 ||
            rowCount(y.separations) !== 0 ||
            x.releaseFrom !== y.releaseFrom ||
            x.giveTo !== null ||
            y.giveTo !== null ||
            !everyOutcome(x, y, pairing)
        ) {
            return false;
        }
        const l: borrow<Fault | BoundCheck | null> = x.check;
        const r: borrow<Fault | BoundCheck | null> = y.check;
        if (l === null || r === null) {
            if (l !== null || r !== null) {
                return false;
            }
        } else if (is<BoundCheck>(l)) {
            if (!is<BoundCheck>(r) || !bounds(l, r)) {
                return false;
            }
        } else if (is<BoundCheck>(r) || l.label !== r.label) {
            return false;
        }
    }
    return true;
}
