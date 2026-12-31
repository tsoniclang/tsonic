// Part 24 §2. One delivery index for the selected bodies and values.
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Id } from "../../../base/identity/id.js";
import { Graph } from "../../../base/order/graph.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Body } from "../../../core/bodies/body.js";
import { Fillers, wholeSlot } from "../../../core/bodies/fillers.js";
import { resultOf } from "../../../core/bodies/inputs.js";
import { slotOf, type Use, useEnd, usePut, useRead, type Verified } from "../../../core/bodies/verified.js";
import { Call, ValueTarget } from "../../../core/operations/call.js";
import type { OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../../core/operations/transfer.js";
import { ClosureBuild, Widen } from "../../../core/operations/build.js";
import { CallableConstant, type Constant } from "../../../core/storage/constant.js";
import {
    type ClosureId,
    type ClosureKey,
    type DeliveryId,
    type DeliveryKey,
    type ExternalId,
    type ExternalKey,
    InstanceKey,
} from "../../../core/storage/key.js";
import type { Requirement } from "../../../core/storage/layout.js";
import type { Place, Taken } from "../../../core/storage/place.js";
import { isLocal, isTemporary, type Slot, type SlotId } from "../../../core/storage/slot.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { kindCallable, kindInterface } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";

// The numbers of the nodes: first the bodies, then for each type its release and the call of a function value, then the
// external functions and the requirements of the interfaces.
export class Nodes implements ImplicitlyCopyable {
    private readonly bodies: uint32;
    private readonly types: uint32;
    private readonly externals: uint32;
    private readonly perType: uint32;
    readonly native: uint32;
    readonly count: uint32;

    constructor(program: Program, bodies: BodyList) {
        const types = program.types.count();
        this.bodies = bodies.count;
        this.perType = types;
        this.types = bodies.count + types * 2;
        this.externals = this.types + program.externals();
        this.native = this.externals + program.rows.requirements.count();
        this.count = this.native + 1;
    }

    release(type: TypeId): uint32 {
        return this.bodies + type.position;
    }
    value(type: TypeId): uint32 {
        return this.bodies + this.perType + type.position;
    }
    external(id: ExternalId): uint32 {
        return this.types + id.position;
    }
    requirement(id: Id<Requirement>): uint32 {
        return this.externals + id.position;
    }

    decodeCallable(source: uint32, target: uint32): CallableLink | null {
        const first = this.bodies + this.perType;
        if (target < first || target >= this.types) {
            return null;
        }
        const type = new Id<TypeRow>(target - first);
        if (source < this.bodies) {
            return new CallableLink(type, source);
        }
        if (source < this.types || source >= this.externals) {
            throw new Error("Invalid callable supplier");
        }
        return new CallableLink(type, new Id<ExternalKey>(source - this.types));
    }
}

export function valueType(program: Program, rows: Body, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) {
        return rows.slot(value).type;
    }
    const constant = program.value(value);
    return is<CallableConstant>(constant) ? constant.type : null;
}

export class CallableLink implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly supplier: uint32 | ExternalId;

    constructor(type: TypeId, supplier: uint32 | ExternalId) {
        this.type = type;
        this.supplier = supplier;
    }
}

// Suppliers are the work queue. PairIndex appends only the first visit
// to a destination, even if two paths meet or a conversion returns to it.
// A callable destination is a value node. A delivery names the type itself.
function extend(suppliers: mut<PairIndex>, pairs: PairIndex, count: uint32, base: uint32): void {
    if (pairs.count() === 0 || suppliers.count() === 0) {
        return;
    }
    let graph = new Graph(count);
    for (let i: uint32 = 0; i < pairs.count(); i += 1) {
        graph.connect(pairs.leftAt(i), pairs.rightAt(i));
    }
    for (let i: uint32 = 0; i < suppliers.count(); i += 1) {
        const source = suppliers.leftAt(i);
        const type = suppliers.rightAt(i) - base;
        for (let edge = graph.first(type); edge !== 0; edge = graph.next(edge)) {
            suppliers.insert(source, base + graph.target(edge), 0);
        }
    }
}

export class Dispatch {
    readonly nodes: Nodes;
    readonly locals: PairIndex;
    private readonly direct: PairIndex;
    private readonly links: PairIndex;
    private readonly deliveries: PairIndex;
    private readonly callables: PairIndex;
    private readonly interfaces: PairIndex;
    private readonly indirect: Uint32Vector;

    constructor(program: Program, bodies: BodyList, selected: DemandIndex | null) {
        const nodes = new Nodes(program, bodies);
        let direct = new PairIndex();
        let locals = new PairIndex();
        let links = new PairIndex();
        let deliveries = new PairIndex();
        let callables = new PairIndex();
        let interfaces = new PairIndex();
        const values = selected === null ? program.values() : selected.constantCount();
        for (let i: uint32 = 0; i < values; i += 1) {
            const id = selected === null ? new Id<Constant>(i) : selected.constantAt(i);
            const row = program.value(id);
            if (!is<CallableConstant>(row)) {
                continue;
            }
            const target = row.target;
            const source = is<Id<InstanceKey>>(target) ? bodies.instance(target) : nodes.external(target);
            links.insert(source, nodes.value(row.type), 0);
        }
        for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            if (selected !== null && !selected.delivery(id)) {
                continue;
            }
            deliveries.insert(i, program.delivery(id).seen.position, 0);
        }
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            if (selected !== null && !selected.body(i)) {
                continue;
            }
            const code = bodies.code(program, i);
            let closures = false;
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const build = code.body.row(id).operation;
                if (is<ClosureBuild>(build)) {
                    closures = true;
                    links.insert(bodies.closure(build.body), nodes.value(code.body.slot(build.result).type), 0);
                } else if (is<Widen>(build) && !build.from.same(build.to)) {
                    const from = program.types.kind(build.from);
                    const to = program.types.kind(build.to);
                    if (from.same(kindCallable) && to.same(kindCallable)) {
                        callables.insert(build.from.position, build.to.position, 0);
                    } else if (from.same(kindInterface) && to.same(kindInterface)) {
                        interfaces.insert(build.from.position, build.to.position, 0);
                    }
                }
            }
            if (closures && selected !== null) {
                indexDirect(direct, locals, code, i);
            }
        }
        const types = program.types.count();
        extend(links, callables, types, nodes.value(new Id<TypeRow>(0)));
        extend(deliveries, interfaces, types, 0);
        // A change of guarantees preserves the slots and the concrete tag.
        // Requirement identities, in contrast, belong to the receiving view.
        for (let i: uint32 = 0; i < deliveries.count(); i += 1) {
            const row = program.delivery(new Id<DeliveryKey>(deliveries.leftAt(i)));
            const seen = new Id<TypeRow>(deliveries.rightAt(i));
            for (let slot: uint32 = 0; slot < row.functions.count; slot += 1) {
                const method = program.at(row.functions, slot);
                links.insert(bodies.instance(method), nodes.requirement(program.requirementAt(seen, slot)), 0);
            }
        }
        let indirect = zeros(bodies.count);
        for (let i: uint32 = 0; i < links.count(); i += 1) {
            const source = links.leftAt(i);
            if (source < bodies.count) {
                indirect.replace(source, 1);
            }
        }
        this.direct = move(direct);
        this.locals = move(locals);
        this.indirect = move(indirect);
        this.nodes = nodes;
        this.links = move(links);
        this.deliveries = move(deliveries);
        this.callables = move(callables);
        this.interfaces = move(interfaces);
    }

    directCallOnly(body: uint32, slot: SlotId): boolean {
        const owner = this.direct.lookup(body, slot.position);
        return owner !== null && owner === slot.position;
    }

    directClosure(body: uint32, target: ValueTarget): ClosureId | null {
        const known = target.known;
        const callee = target.callee;
        if (!is<Id<ClosureKey>>(known) || !is<Id<Slot>>(callee)) {
            return null;
        }
        return this.direct.lookup(body, callee.position) === null ? null : known;
    }

    supplies(source: uint32, type: TypeId): boolean {
        return this.links.lookup(source, this.nodes.value(type)) !== null;
    }

    indirectCaller(body: uint32): boolean {
        return this.indirect.at(body) !== 0;
    }
    count(): uint32 {
        return this.links.count();
    }
    callable(link: uint32): CallableLink | null {
        return this.nodes.decodeCallable(this.links.leftAt(link), this.links.rightAt(link));
    }
    source(link: uint32): uint32 {
        return this.links.leftAt(link);
    }
    target(link: uint32): uint32 {
        return this.links.rightAt(link);
    }

    deliveryCount(): uint32 {
        return this.deliveries.count();
    }
    deliveryId(index: uint32): DeliveryId {
        return new Id<DeliveryKey>(this.deliveries.leftAt(index));
    }
    deliveryType(index: uint32): TypeId {
        return new Id<TypeRow>(this.deliveries.rightAt(index));
    }

    callableCount(): uint32 {
        return this.callables.count();
    }
    supplierType(pair: uint32): TypeId {
        return new Id<TypeRow>(this.callables.leftAt(pair));
    }
    seenType(pair: uint32): TypeId {
        return new Id<TypeRow>(this.callables.rightAt(pair));
    }

    interfaceCount(): uint32 {
        return this.interfaces.count();
    }
    interfaceSupplier(pair: uint32): TypeId {
        return new Id<TypeRow>(this.interfaces.leftAt(pair));
    }
    interfaceSeen(pair: uint32): TypeId {
        return new Id<TypeRow>(this.interfaces.rightAt(pair));
    }
}

const constructed: uint32 = 1;
const called: uint32 = 2;
const other: uint32 = 4;

function initialClosure(code: Verified, makers: Fillers, use: Use): ClosureId | null {
    const site = use.site;
    if (!is<Id<OperationRow>>(site)) {
        return null;
    }
    const op = code.body.row(site).operation;
    if (is<ClosureBuild>(op)) {
        return op.body;
    }
    if (!is<Write>(op) || wholeSlot(code.body, op.place) === null) {
        return null;
    }
    const source = op.value;
    if (!is<Id<Slot>>(source) || !isTemporary(code.body.slot(source))) {
        return null;
    }
    const build = makers.only(source);
    return is<ClosureBuild>(build) ? build.body : null;
}

function invocation(code: Verified, use: Use, slot: SlotId): boolean {
    const site = use.site;
    if (!use.action.same(useRead) || use.order !== 0 || !is<Id<OperationRow>>(site)) {
        return false;
    }
    const op = code.body.row(site).operation;
    if (!is<Call>(op) || !is<ValueTarget>(op.target)) {
        return false;
    }
    const callee = op.target.callee;
    return is<Id<Slot>>(callee) && callee.same(slot);
}

function calleeLoad(code: Verified, makers: Fillers, use: Use, marks: Uint32Vector): SlotId | null {
    const site = use.site;
    if (!is<Id<OperationRow>>(site)) {
        return null;
    }
    const instruction = code.body.row(site);
    const op = instruction.operation;
    const subject = use.subject;
    if (!is<Id<Place>>(subject) || wholeSlot(code.body, subject) === null || !is<Borrow | Copy | Move>(op)) {
        return null;
    }
    const slot = resultOf(instruction.operation);
    if (slot === null) {
        return null;
    }
    const source = makers.source(slot);
    if (
        isTemporary(code.body.slot(slot)) &&
        source !== null &&
        source.same(site) &&
        marks.at(slot.position) === called
    ) {
        return slot;
    }
    return null;
}

function indexDirect(direct: mut<PairIndex>, locals: mut<PairIndex>, code: Verified, body: uint32): void {
    const makers = new Fillers(code.body);
    let marks = zeros(code.body.slotCount());
    let initial = zeros(code.body.slotCount());
    // Summarize callee temporaries first. Argument reads and end actions
    // can belong to the same call as the callee, but have distinct roles.
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        if (use.action.same(useEnd)) {
            continue;
        }
        const subject = use.subject;
        const root = slotOf(code, subject);
        if (root === null) {
            continue;
        }
        const n = root.position;
        const before = marks.at(n);
        const local = isLocal(code.body.slot(root));
        if (use.action.same(usePut)) {
            if (local) {
                const first = (before & constructed) === 0 ? initialClosure(code, makers, use) : null;
                initial.replace(n, first === null ? 0 : first.position + 1);
                marks.replace(n, before | constructed | (first === null ? other : 0));
            }
        } else if (is<Id<Slot>>(subject)) {
            marks.replace(n, before | (invocation(code, use, root) ? called : other));
        } else if (!local) {
            marks.replace(n, other);
        }
    }
    let owners = zeros(code.body.slotCount());
    // A local can be borrowed several times for separate direct calls.
    // A single non-callee use invalidates the permission for the binding.
    for (let i: uint32 = 0; i < code.useCount(); i += 1) {
        const use = code.use(new Id<Use>(i));
        const subject = use.subject;
        if (!is<Id<Place>>(subject) || use.action.same(useEnd) || use.action.same(usePut)) {
            continue;
        }
        const root = code.body.place(subject).root;
        if (is<Id<Slot>>(root) && (marks.at(root.position) & constructed) !== 0) {
            const callee = calleeLoad(code, makers, use, marks);
            if (callee !== null) {
                owners.replace(callee.position, root.position + 1);
            }
            const role = callee === null ? other : called;
            const before = marks.at(root.position);
            marks.replace(root.position, before | role);
        }
    }
    for (let i: uint32 = 0; i < marks.count(); i += 1) {
        const supplier = initial.at(i);
        if (supplier !== 0) {
            locals.insert(body, i, supplier - 1);
        }
        // Index a load only after all uses of its binding are known.
        const from = owners.at(i);
        const owner = from === 0 ? i : from - 1;
        if (marks.at(owner) === (constructed | called)) {
            direct.insert(body, i, owner);
        }
    }
}
