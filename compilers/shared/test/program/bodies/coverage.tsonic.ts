import { Id } from "../../../src/base/identity/id.js";
import type { IdList } from "../../../src/base/identity/list.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { Call } from "../../../src/core/bodies/expressions.js";
import type { Site, Structure } from "../../../src/core/bodies/links.js";
import { type ActionId, Start, type StartId } from "../../../src/core/bodies/release.js";
import { Sequence } from "../../../src/core/bodies/statements.js";
import {
    BindingRef,
    ExpressionRef,
    Handoff,
    Invoke,
    type Occurrence,
    type Point,
    StatementRef,
} from "../../../src/core/bodies/structure.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { Begin } from "../../../src/core/operations/build.js";
import type { Operation } from "../../../src/core/operations/operation.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import { ArmPart, type CleanupPart } from "../../../src/core/storage/layout.js";
import type { Operand, Taken } from "../../../src/core/storage/place.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { kindUnion } from "../../../src/types/domains/domains.js";
import type { Types } from "../../../src/types/formation/formation.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import type { BodyList } from "../../../src/program/rows/body-list.js";
import type { KernelInstance } from "../../../src/program/rows/kernels.js";
import type { Facts } from "../../../src/program/targets/selection/facts.js";
import type { Assembly, Program } from "../../../src/program/rows/program.js";
import {
    Device,
    type Domain,
    Host,
    type Invocation,
    type SelectedBody,
} from "../../../src/program/targets/control/bodies.js";
import { type Event, Outcomes, type Use } from "../../../src/program/targets/control/events.js";
import {
    ById,
    type Choice,
    type Entry,
    select,
    type Selection,
    SelectionIssue,
} from "../../../src/program/targets/publication/select.js";
import { AccessProof } from "./access.tsonic.js";
import { checkKernelBody, checkLaunches, proofNumber } from "./kernels.tsonic.js";
import { phaseName } from "./phase.tsonic.js";
import { Projections } from "./projection.tsonic.js";
import { delivery, type Delivery } from "./traversal.tsonic.js";

function sameOccurrence(left: Occurrence, right: Occurrence): boolean {
    if (is<StatementRef>(left)) {
        return is<StatementRef>(right) && left.owner.serial === right.owner.serial && left.position === right.position;
    }
    return is<ExpressionRef>(right) && left.owner.serial === right.owner.serial && left.position === right.position;
}

// This crossing test can see the sealed proof and the independently published
// body. The writer-side executor must only use the latter.
function events(site: Site, expected: Occurrence, rows: List<Event>): void {
    if (rowCount(site.phases) !== rowCount(rows)) {
        throw new Error("Changed phase count during publication");
    }
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const event = rowAt(rows, i);
        if (phaseName(event.phase) !== phaseName(rowAt(site.phases, i))) {
            throw new Error("Changed phase during publication");
        }
        if (!is<Outcomes>(event.outcomes) && rowCount(event.outcomes) < 2) {
            throw new Error("Event needs a single outcome or multiple entries");
        }
        const point = event.point;
        if (!sameOccurrence(point.node, expected) || point.phase !== i) {
            throw new Error("Event at the wrong occurrence or phase");
        }
    }
}

function ownPoint(ref: ExpressionRef, point: Point): void {
    const node = point.node;
    if (!is<ExpressionRef>(node) || node.owner.serial !== ref.owner.serial || node.position !== ref.position) {
        throw new Error("Call phase on a different occurrence");
    }
}

function sameName(left: string | null, right: string | null): boolean {
    return left === null ? right === null : right !== null && left === right;
}

function compare(code: Body, body: SelectedBody): void {
    const rows = code.structure();
    if (body.owner.serial === rows.owner.serial || body.root.position !== rows.root.position) {
        throw new Error("Selection reused a closed owner or changed the root");
    }
    if (!is<Sequence>(body.statement(body.root).kind)) {
        throw new Error("Selected root is not a sequence");
    }
    if (rowCount(rows.links) !== code.operationCount()) {
        throw new Error("Closed structure does not cover all operations");
    }
    // Verification can append error storage and homes after the original
    // bindings were sealed. Only the original prefix has declaration rows.
    if (rowCount(rows.bindings) > code.slotCount()) {
        throw new Error("Closed binding has no slot");
    }
    for (let i: uint32 = 0; i < rowCount(rows.bindings); i += 1) {
        const original = rowAt(rows.bindings, i);
        const name = code.slot(original.slot).name;
        const actual = body.binding(new BindingRef(body.owner, i));
        if (
            original.binding.position !== i ||
            original.scope.position !== actual.scope.position ||
            !sameName(name === null ? null : name.text, actual.name)
        ) {
            throw new Error("Selected binding changed its identity, scope or spelling");
        }
    }
    for (let i: uint32 = 0; i < rowCount(rows.statements); i += 1) {
        const ref = new StatementRef(body.owner, i);
        events(rowAt(rows.statements, i).site, ref, body.statement(ref).events);
    }
    for (let i: uint32 = 0; i < rowCount(rows.expressions); i += 1) {
        const ref = new ExpressionRef(body.owner, i);
        const original = rowAt(rows.expressions, i);
        const actual = body.expression(ref);
        if (!original.type.same(actual.type)) {
            throw new Error("Selected expression changed its closed type");
        }
        events(original.site, ref, actual.events);
        if (is<Call<Use, Invocation>>(actual.kind)) {
            const handoff = actual.kind.handoff;
            const invoke = actual.kind.invoke;
            ownPoint(ref, handoff);
            ownPoint(ref, invoke);
            if (
                !is<Handoff>(rowAt(actual.events, handoff.phase).phase) ||
                !is<Invoke>(rowAt(actual.events, invoke.phase).phase)
            ) {
                throw new Error("Call handoff or invocation points at a different phase");
            }
        }
    }
}

class Reading {
    readonly number: uint32;
    readonly device: boolean;
    readonly stamp: uint32;
    readonly scopes: uint32;
    readonly proof: AccessProof;
    readonly projections: Projections;

    constructor(program: Program, selected: Selection, number: uint32, domain: Domain) {
        const body = selected.body(number, domain);
        const id = body.id;
        const list: borrow<BodyList> = selected.facts.bodies;
        const at = is<Id<InstanceKey>>(id) ? list.instance(id) : list.closure(id);
        const source = proofNumber(program, selected.facts, number, domain);
        if (at !== source || body.number !== number || is<Device>(body.domain) !== is<Device>(domain)) {
            throw new Error("Selection returned a different body or domain");
        }
        if (selected.body(number, domain).owner.serial !== body.owner.serial) {
            throw new Error("Repeated body read changed its stamp");
        }
        const verified: borrow<Verified> = list.code(program, source);
        const code: borrow<Body> = verified.body;
        compare(code, body);
        this.proof = new AccessProof(program, verified, selected.facts, body, source);
        checkKernelBody(program, selected.facts, code, body);
        this.number = number;
        this.device = is<Device>(domain);
        this.stamp = body.owner.serial;
        this.scopes = code.scopeCount();
        this.projections = new Projections(body, code);
    }
}

export function libraryEntries(assembly: Assembly): uint32 | null {
    return assembly.program.main === null ? assembly.program.entries() : null;
}

// Select each library entry by identity. Equal exported names in different
// modules and overloads cannot hide an entry or cause a repeated name issue.
export function readingSelection(assembly: mut<Assembly>, root: uint32 | null): Selection {
    let choices = createList<Choice>();
    if (root !== null) {
        appendRow<Choice>(choices, new ById(new Id<Entry>(root)));
    }
    const selected = select(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error(selected.reason);
    }
    const facts: borrow<Facts> = selected.facts;
    if (rowCount(facts.entries) !== 1) {
        throw new Error("Expected one root");
    }
    const instance = rowAt(facts.entries, 0).instance;
    const wanted = root === null ? assembly.program.main : assembly.program.entry(root).instance;
    if (wanted === null || !instance.same(wanted) || !facts.index.body(facts.bodies.instance(instance))) {
        throw new Error("Selection omitted the requested entry body");
    }
    return move(selected);
}

export function readingBody(selected: Selection, number: uint32, device: boolean): borrow<SelectedBody, selected> {
    return device ? selected.body(number, new Device()) : selected.body(number, new Host());
}

// Whether each alternative of the second type is one of the first. Types are given by number.
export function narrowedReading(assembly: Assembly, whole: uint32, part: uint32): boolean {
    const types: borrow<Types> = assembly.program.types;
    const source = new Id<TypeRow>(whole);
    const result = new Id<TypeRow>(part);
    const narrow = types.kind(result).same(kindUnion);
    const count: uint32 = narrow ? types.alternativeCount(result) : 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const wanted = narrow ? types.alternative(result, i) : result;
        let found = false;
        for (let j: uint32 = 0; types.kind(source).same(kindUnion) && j < types.alternativeCount(source); j += 1) {
            found = found || types.alternative(source, j).same(wanted);
        }
        if (!found) {
            return false;
        }
    }
    return true;
}

export function readings(assembly: Assembly, selected: Selection): List<Reading> {
    const facts: borrow<Facts> = selected.facts;
    let result = createList<Reading>();
    for (let i: uint32 = 0; i < facts.bodies.count; i += 1) {
        if (facts.index.body(i)) {
            appendRow(result, new Reading(assembly.program, selected, i, new Host()));
        }
    }
    for (let i: uint32 = 0; i < facts.kernels.additionalHosts(); i += 1) {
        appendRow(result, new Reading(assembly.program, selected, facts.bodies.count + i, new Host()));
    }
    checkLaunches(assembly.program, selected);
    const devices: borrow<IdList<KernelInstance>> = facts.kernels.devices;
    // Device numbers identify bindings. Two deliveries of the same closed
    // proof with different suppliers must each get an independent reading.
    for (let i: uint32 = 0; i < devices.count(); i += 1) {
        if (facts.kernels.deviceNumber(devices.at(i).position) !== i) {
            throw new Error("Device number does not identify its selected kernel instance");
        }
        appendRow(result, new Reading(assembly.program, selected, i, new Device()));
    }
    return move(result);
}

// Let the negative tests change a single piece of evidence in an isolated
// project copy without knowing how BodyRows keeps open and sealed storage.
export function entryCode(assembly: Assembly): borrow<Verified, assembly> {
    const root = assembly.program.entry(0).instance;
    return assembly.program.instance(root).code;
}

export function checkedInstances(assembly: Assembly): uint32 {
    return assembly.program.instances();
}

export function instanceStructure(assembly: Assembly, position: uint32): borrow<Structure, assembly> {
    return assembly.program.instance(new Id<InstanceKey>(position)).code.body.structure();
}

export function entryStructure(assembly: Assembly): borrow<Structure, assembly> {
    return entryCode(assembly).body.structure();
}

export function publicationIssue(assembly: mut<Assembly>): SelectionIssue | null {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const result = select(assembly, choices);
    return is<SelectionIssue>(result) ? result : null;
}

export function readDelivery(assembly: mut<Assembly>): Delivery {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const result = select(assembly, choices);
    if (is<SelectionIssue>(result)) {
        throw new Error(result.reason);
    }
    const instance = rowAt(result.facts.entries, 0).instance;
    return delivery(result.body(result.facts.bodies.instance(instance), new Host()));
}

// The private walker needs the discriminant even when a literal and a
// local happen to have the same numeric index in their respective tables.
export function proofConstant(value: Operand | Taken): boolean {
    return is<Id<Constant>>(value);
}

export function proofBegin(value: Operation): boolean {
    return is<Begin>(value);
}

export function proofStart(value: StartId | ActionId): boolean {
    return is<Id<Start>>(value);
}

export function cleanupArm(value: CleanupPart): boolean {
    return is<ArmPart>(value);
}
