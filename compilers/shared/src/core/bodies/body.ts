import type { OpenOperation } from "../../types/builtins/open-numbers.js";
import { type BodyStamp, ExpressionRef, type Occurrence, Point, StatementRef } from "./structure.js";
import {
    StructureRows,
    type ExpressionRow,
    type Link,
    type Local,
    type ScopeRow,
    type StatementRow,
    Structure,
} from "./links.js";
import { Sequence } from "./statements.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { appendRow, createList, type List, editRow, popRow, rowAt, rowCount } from "../../platform/list.js";
import { Id } from "../../base/identity/id.js";
import { Arena } from "../../base/identity/arena.js";
import type { IdList } from "../../base/identity/list.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { Block } from "../storage/block.js";
import type { Capture } from "../operations/build.js";
import { type LoopMark, rootScope, type ScopeId, type ScopeMark } from "../storage/marks.js";
import type { OperationId, OperationRow } from "../operations/operation.js";
import type { NamedElement } from "../operations/parts.js";
import type { MemberField, Place, Step, Taken } from "../storage/place.js";
import { Pool } from "../storage/pool.js";
import { Run, type BodyPool } from "../storage/run.js";
import type { InstanceKey, OverloadKey, RequirementKey } from "../storage/key.js";
import type { Slot, SlotId } from "../storage/slot.js";
import type { PassingMode, TypeId, TypeRow } from "../../types/rows/type-rows.js";

// Family-local positions can coincide. Keep separate keys without packing
// either the position or the phase into fewer than 32 bits.
class Recording {
    private statements: PairIndex;
    private expressions: PairIndex;
    private counts: Uint32Vector;
    private links: List<Link>;

    constructor() {
        this.statements = new PairIndex();
        this.expressions = new PairIndex();
        this.counts = new Uint32Vector(0xffff_ffff);
        this.links = createList<Link>();
    }

    next(point: Point): uint32 {
        const node = point.node;
        const index = is<StatementRef>(node)
            ? this.statements.lookup(node.position, point.phase)
            : this.expressions.lookup(node.position, point.phase);
        return index === null ? 0 : this.counts.at(index);
    }

    add(this: mut<Recording>, link: Link, position: uint32): void {
        const point = link.point;
        const node = point.node;
        if (position !== rowCount(this.links) || link.position !== this.next(point)) {
            throw new Error("Operation and phase ordinals must be consecutive");
        }
        const next = this.counts.count();
        const index = is<StatementRef>(node)
            ? this.statements.insert(node.position, point.phase, next)
            : this.expressions.insert(node.position, point.phase, next);
        if (index === null) {
            this.counts.append(1);
        } else {
            this.counts.replace(index, link.position + 1);
        }
        appendRow(this.links, link);
    }

    take(this: owned<Recording>, count: uint32): List<Link> {
        if (rowCount(this.links) !== count) {
            throw new Error("Missing operation link");
        }
        const emptyLinks = createList<Link>();
        const links = move(this.links);
        this.links = move(emptyLinks);
        return move(links);
    }
}

export class Branch implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly destination: uint32;
    readonly yes: boolean;

    readonly subject: TypeId | null;

    readonly point: Point;
    constructor(source: uint32, destination: uint32, yes: boolean, subject: TypeId | null, point: Point) {
        this.point = point;
        this.source = source;
        this.destination = destination;
        this.subject = subject;
        this.yes = yes;
    }
}

export const omittedQuotes: uint32 = 1;
export const omittedView: uint32 = 2;
export const omittedSelection: uint32 = 4;

export const joinedStorage: uint32 = 1;
export const joinedRelease: uint32 = 2;
export const joinedFallible: uint32 = 3;

export class TypeIdentity implements ImplicitlyCopyable {
    readonly expression: uint32;
    readonly subject: TypeId;

    constructor(expression: uint32, subject: TypeId) {
        this.expression = expression;
        this.subject = subject;
    }
}

export class WholeTest implements ImplicitlyCopyable {
    readonly point: Point;
    readonly constant: boolean | null;
    readonly matched: TypeId | null;
    constructor(point: Point, constant: boolean | null, matched: TypeId | null) {
        this.point = point;
        this.constant = constant;
        this.matched = matched;
    }
}

export class PhaseOrigin implements ImplicitlyCopyable {
    readonly point: Point;
    readonly conversion: boolean;
    constructor(point: Point, conversion: boolean) {
        this.point = point;
        this.conversion = conversion;
    }
}

export class PhaseShift implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly phase: uint32;
    readonly origin: PhaseOrigin;
    constructor(position: uint32, phase: uint32, origin: PhaseOrigin) {
        this.position = position;
        this.phase = phase;
        this.origin = origin;
    }
}

function copyPositions(values: Uint32Vector | null): Uint32Vector | null {
    if (values === null) {
        return null;
    }
    let result = new Uint32Vector(values.count());
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        result.append(values.at(i));
    }
    return move(result);
}

// Each nonempty column maps the whole retained prefix to the original numbers in Template.whole.
export class TemplatePositions {
    readonly owner: BodyStamp;
    tests: List<WholeTest>;
    omitted: List<Point>;
    readonly phases: List<PhaseShift>;
    readonly slots: Uint32Vector | null;
    readonly expressions: Uint32Vector | null;

    readonly statements: Uint32Vector | null;
    readonly bindings: Uint32Vector | null;
    readonly statementCount: uint32;
    readonly bindingCount: uint32;

    constructor(
        owner: BodyStamp,
        phases: owned<List<PhaseShift>>,
        slots: owned<Uint32Vector | null>,
        expressions: owned<Uint32Vector | null>,
        statements: owned<Uint32Vector | null>,
        bindings: owned<Uint32Vector | null>,
        statementCount: uint32,
        bindingCount: uint32,
    ) {
        this.owner = owner;
        this.tests = createList<WholeTest>();
        this.omitted = createList<Point>();
        this.phases = move(phases);
        this.slots = move(slots);
        this.expressions = move(expressions);
        this.statements = move(statements);
        this.bindings = move(bindings);
        this.statementCount = statementCount;
        this.bindingCount = bindingCount;
    }

    copy(): TemplatePositions {
        let phases = createList<PhaseShift>();
        for (let i: uint32 = 0; i < rowCount(this.phases); i += 1) {
            appendRow(phases, rowAt(this.phases, i));
        }
        let result = new TemplatePositions(
            this.owner,
            move(phases),
            copyPositions(this.slots),
            copyPositions(this.expressions),
            copyPositions(this.statements),
            copyPositions(this.bindings),
            this.statementCount,
            this.bindingCount,
        );
        for (let i: uint32 = 0; i < rowCount(this.tests); i += 1) {
            appendRow(result.tests, rowAt(this.tests, i));
        }
        for (let i: uint32 = 0; i < rowCount(this.omitted); i += 1) {
            appendRow(result.omitted, rowAt(this.omitted, i));
        }
        return move(result);
    }
}

function original(position: uint32, count: uint32, column: Uint32Vector | null): uint32 {
    if (position >= count || (column !== null && column.count() !== count)) {
        throw new Error("Missing original position in template");
    }
    return column === null ? position : column.at(position);
}

// All compactions keep the survivors in order. No reverse table is needed.
function retainedPosition(source: uint32, count: uint32, column: Uint32Vector | null): uint32 | null {
    if (column === null) {
        return source < count ? source : null;
    }
    if (column.count() !== count) {
        throw new Error("Missing original position in template");
    }
    if (count === 0 || source < column.at(0)) {
        return null;
    }
    const found = column.last(source);
    return column.at(found) === source ? found : null;
}

export class CalculationSite implements ImplicitlyCopyable {
    readonly expression: uint32;
    readonly subject: TypeId;
    readonly operation: OpenOperation | null;
    readonly right: TypeId | null;

    constructor(expression: uint32, subject: TypeId, operation: OpenOperation | null, right: TypeId | null) {
        this.expression = expression;
        this.subject = subject;
        this.operation = operation;
        this.right = right;
    }
}

export class EvaluationInputs {
    readonly expression: uint32;
    readonly terms: IdList<TypeRow>;
    constructor(expression: uint32, terms: owned<IdList<TypeRow>>) {
        this.expression = expression;
        this.terms = move(terms);
    }
}

export class TemplateTypes {
    private readonly positions: TemplatePositions;
    readonly statementCount: uint32;
    readonly bindingCount: uint32;
    // Position in Template.whole, before selection renumbers the surviving arrows.
    readonly path: uint32;
    forwarded(point: Point): uint32 | null {
        const node = point.node;
        const shifts: borrow<List<PhaseShift>> = this.positions.phases;
        for (let i: uint32 = 0; i < rowCount(shifts); i += 1) {
            const step = rowAt(shifts, i);
            const origin = step.origin;
            if (origin.conversion || origin.point.phase !== point.phase) {
                continue;
            }
            const source = origin.point.node;
            if (
                is<ExpressionRef>(node)
                    ? is<ExpressionRef>(source) && source.position === node.position
                    : is<StatementRef>(source) && source.position === node.position
            ) {
                return step.position;
            }
        }
        return null;
    }

    omittedPhases(): borrow<List<Point>, this> {
        return this.positions.omitted;
    }
    wholeTests(): borrow<List<WholeTest>, this> {
        return this.positions.tests;
    }
    readonly choices: List<Branch>;
    identities: List<TypeIdentity>;
    calculations: List<CalculationSite>;
    evaluations: List<EvaluationInputs>;
    calls: List<InstanceKey | RequirementKey | OverloadKey | null>;
    readonly steps: IdList<TypeRow>;
    readonly owner: BodyStamp;
    readonly slots: IdList<TypeRow>;
    readonly expressions: IdList<TypeRow>;
    // The type of a returned value. An asynchronous function returns a T and has the result Task<T> in its signature.
    readonly result: TypeId | null;
    signature: TypeId | null;
    armImages: PairIndex | null;

    constructor(
        source: Body,
        path: uint32,
        choices: owned<List<Branch>>,
        steps: owned<IdList<TypeRow>>,
        slots: owned<IdList<TypeRow>>,
        expressions: owned<IdList<TypeRow>>,
        positions: owned<TemplatePositions>,
    ) {
        const open: borrow<TemplateTypes | null> = source.rows.template;
        const result = source.result;
        this.path = path;
        this.statementCount = positions.statementCount;
        this.bindingCount = positions.bindingCount;
        this.owner = positions.owner;
        this.positions = move(positions);
        this.result = open === null ? (result === null ? null : result.type) : open.result;
        this.signature = open === null ? null : open.signature;
        this.armImages = null;
        if (open !== null && open.armImages !== null) {
            const prior: borrow<PairIndex> = open.armImages;
            let images = new PairIndex();
            for (let i: uint32 = 0; i < prior.count(); i += 1) {
                images.insert(prior.leftAt(i), prior.rightAt(i), prior.valueAt(i));
            }
            this.armImages = move(images);
        }
        this.choices = move(choices);
        this.steps = move(steps);
        this.slots = move(slots);
        this.expressions = move(expressions);
        this.identities = createList<TypeIdentity>();
        this.calculations = createList<CalculationSite>();
        this.evaluations = createList<EvaluationInputs>();
        this.calls = createList<InstanceKey | RequirementKey | OverloadKey | null>();
    }

    shift(statement: boolean, position: uint32, phase: uint32): PhaseOrigin | null {
        const shifts: borrow<List<PhaseShift>> = this.positions.phases;
        let start: uint32 = 0;
        let end = rowCount(shifts);
        while (start < end) {
            const width = end - start;
            const middle = start + (width - (width % 2)) / 2;
            const row: PhaseShift = rowAt(shifts, middle);
            const left = is<StatementRef>(row.origin.point.node);
            if (left === statement && row.position === position && row.phase === phase) {
                return row.origin;
            }
            if (
                left !== statement ? left : row.position < position || (row.position === position && row.phase < phase)
            ) {
                start = middle + 1;
            } else {
                end = middle;
            }
        }
        return null;
    }

    sourceSlot(position: uint32): uint32 {
        return original(position, this.slots.count(), this.positions.slots);
    }

    sourceExpression(position: uint32): uint32 {
        return original(position, this.expressions.count(), this.positions.expressions);
    }

    sourceStatement(position: uint32): uint32 {
        return original(position, this.statementCount, this.positions.statements);
    }

    sourceBinding(position: uint32): uint32 {
        return original(position, this.bindingCount, this.positions.bindings);
    }

    localSlot(source: uint32): uint32 | null {
        return retainedPosition(source, this.slots.count(), this.positions.slots);
    }

    localExpression(source: uint32): uint32 | null {
        return retainedPosition(source, this.expressions.count(), this.positions.expressions);
    }

    localStatement(source: uint32): uint32 | null {
        return retainedPosition(source, this.statementCount, this.positions.statements);
    }

    localBinding(source: uint32): uint32 | null {
        return retainedPosition(source, this.bindingCount, this.positions.bindings);
    }
}

// The proof operations and their links have a single append path. Sealing
// replaces the construction indices with the typed tree in the same owner.
export class BodyRows {
    joined: PairIndex | null;
    template: TemplateTypes | null;
    readonly owner: BodyStamp;
    // While building there is exactly one movable recording. Sealing consumes
    // it through popRow so a mutable borrower cannot move a field out of this.
    private state: List<Recording> | Structure;
    slots: Arena<Slot>;
    steps: Arena<Step>;
    members: Arena<MemberField>;
    places: Arena<Place>;
    private inferred: PairIndex;
    taken: Arena<Taken>;
    captures: Arena<Capture>;
    elements: Arena<NamedElement>;
    operations: Arena<OperationRow>;
    scopes: Arena<ScopeMark>;
    loops: Arena<LoopMark>;
    pool: Pool<BodyPool>;

    constructor(owner: BodyStamp) {
        this.owner = owner;
        this.joined = null;
        this.template = null;
        let recording = createList<Recording>();
        appendRow(recording, new Recording());
        this.state = move(recording);
        this.slots = new Arena<Slot>();
        this.steps = new Arena<Step>();
        this.members = new Arena<MemberField>();
        this.places = new Arena<Place>();
        this.inferred = new PairIndex();
        this.taken = new Arena<Taken>();
        this.captures = new Arena<Capture>();
        this.elements = new Arena<NamedElement>();
        this.operations = new Arena<OperationRow>();
        this.scopes = new Arena<ScopeMark>();
        this.loops = new Arena<LoopMark>();
        this.pool = new Pool<BodyPool>();
    }

    private checkOwner(point: Point): void {
        const node = point.node;
        if (is<StatementRef>(node)) {
            if (node.owner.serial !== this.owner.serial) {
                throw new Error("Foreign statement point");
            }
        } else if (node.owner.serial !== this.owner.serial) {
            throw new Error("Foreign expression point");
        }
    }

    supply(this: mut<BodyRows>, input: Id<Taken>, binder: uint32, live: TypeId | null): void {
        if (this.inferred.insert(input.position, 0, binder) !== null) {
            throw new Error("Duplicate inferred input");
        }
        if (live !== null) {
            this.inferred.insert(input.position, 1, live.position);
        }
    }
    binder(input: Id<Taken>): uint32 | null {
        return this.inferred.lookup(input.position, 0);
    }
    live(input: Id<Taken>): TypeId | null {
        const value = this.inferred.lookup(input.position, 1);
        return value === null ? null : new Id<TypeRow>(value);
    }
    hasSupplies(): boolean {
        return this.inferred.count() !== 0;
    }

    nextOrdinal(point: Point): uint32 {
        this.checkOwner(point);
        const state: borrow<List<Recording> | Structure> = this.state;
        if (is<Structure>(state)) {
            throw new Error("Expected an open point in this body");
        }
        return rowAt(state, 0).next(point);
    }

    record(this: mut<BodyRows>, row: owned<OperationRow>, link: Link): OperationId {
        this.checkOwner(link.point);
        let state: mut<List<Recording> | Structure> = this.state;
        if (is<Structure>(state)) {
            throw new Error("Cannot record in a foreign or sealed body");
        }
        editRow(state, 0).add(link, this.operations.count());
        return this.operations.add(move(row));
    }

    seal(
        this: mut<BodyRows>,
        root: StatementRef,
        statements: owned<List<StatementRow>>,
        expressions: owned<List<ExpressionRow>>,
        bindings: owned<List<Local>>,
        scopes: owned<List<ScopeRow>>,
    ): void {
        if (
            root.owner.serial !== this.owner.serial ||
            root.position >= rowCount(statements) ||
            !is<Sequence>(rowAt(statements, root.position).kind) ||
            rowCount(bindings) !== this.slots.count() ||
            rowCount(scopes) !== this.scopes.count() ||
            rowCount(scopes) === 0
        ) {
            throw new Error("Incomplete body structure");
        }
        let state: mut<List<Recording> | Structure> = this.state;
        if (is<Structure>(state)) {
            throw new Error("Body already sealed");
        }
        const recording = popRow(state);
        const links = move(recording).take(this.operations.count());
        this.state = new Structure(
            this.owner,
            root,
            new StructureRows(move(statements), move(expressions), move(bindings), move(scopes)),
            move(links),
        );
    }

    joinedFailures(): boolean {
        const joined: borrow<PairIndex | null> = this.joined;
        if (joined !== null) {
            for (let i: uint32 = 0; i < joined.count(); i += 1) {
                if (joined.rightAt(i) === 1) {
                    return true;
                }
            }
        }
        return false;
    }

    joinedCall(id: OperationId): boolean {
        const joined: borrow<PairIndex | null> = this.joined;
        return joined !== null && joined.lookup(id.position, 1) !== null;
    }

    joinedPlace(place: Id<Place>): uint32 {
        const ends: borrow<PairIndex | null> = this.joined;
        return ends === null ? 0 : (ends.lookup(place.position, 3) ?? 0);
    }

    joinedRange(id: OperationId): boolean {
        const joined: borrow<PairIndex | null> = this.joined;
        return joined !== null && joined.lookup(id.position, 2) !== null;
    }

    joinedEnd(slot: SlotId): uint32 {
        const open: borrow<TemplateTypes | null> = this.template;
        const ends: borrow<PairIndex | null> = this.joined;
        if (ends === null || open === null || slot.position >= open.slots.count()) {
            return 0;
        }
        return ends.lookup(slot.position, 0) ?? 0;
    }

    structure(): borrow<Structure, this> {
        const state: borrow<List<Recording> | Structure> = this.state;
        if (!is<Structure>(state)) {
            throw new Error("Unsealed body");
        }
        return state;
    }

    block(this: mut<BodyRows>, operations: IdList<OperationRow>): Block {
        const run = this.pool.run(operations);
        return new Block(run.first, run.count);
    }

    operation(block: Block, position: uint32): OperationId {
        return this.pool.at(new Run<OperationRow, BodyPool>(block.first, block.count), position);
    }
}

// What the body gives to its caller.
export class Result implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        this.type = type;
        this.content = content;
    }
}

// The body of a function, of an arrow or of a constant that is evaluated by the compiler.
export class Body {
    // Verification records the body error slot and places needed by its releases.
    error: SlotId | null;
    readonly rootScope: ScopeId;
    rows: BodyRows;
    readonly inputs: Run<Slot, BodyPool>;
    readonly captures: Run<Slot, BodyPool>;
    readonly result: Result | null;
    readonly root: Block;

    constructor(
        rows: owned<BodyRows>,
        inputs: Run<Slot, BodyPool>,
        captures: Run<Slot, BodyPool>,
        result: Result | null,
        root: Block,
    ) {
        if (rows.structure().owner.serial !== rows.owner.serial) {
            throw new Error("Wrong structure owner");
        }
        this.rootScope = rootScope();
        this.error = null;
        this.rows = move(rows);
        this.inputs = inputs;
        this.captures = captures;
        this.result = result;
        this.root = root;
    }

    structure(): borrow<Structure, this> {
        return this.rows.structure();
    }

    sourcePhase(at: Point): PhaseOrigin {
        const node = at.node;
        const tree = this.structure();
        const open: borrow<TemplateTypes | null> = this.rows.template;
        const owner = is<StatementRef>(node) ? node.owner : node.owner;
        if (open === null || owner.serial !== tree.owner.serial) {
            throw new Error("Missing template or wrong phase owner");
        }
        const statement = is<StatementRef>(node);
        const position = is<StatementRef>(node) ? node.position : node.position;
        if (position >= (statement ? rowCount(tree.statements) : rowCount(tree.expressions))) {
            throw new Error("Missing template phase occurrence");
        }
        const count = statement
            ? rowCount(rowAt(tree.statements, position).site.phases)
            : rowCount(rowAt(tree.expressions, position).site.phases);
        if (at.phase >= count) {
            throw new Error("Missing phase of a template occurrence");
        }
        const source: Occurrence = statement
            ? new StatementRef(open.owner, open.sourceStatement(position))
            : new ExpressionRef(open.owner, open.sourceExpression(position));
        return open.shift(statement, position, at.phase) ?? new PhaseOrigin(new Point(source, at.phase), false);
    }

    at<T>(run: Run<T, BodyPool>, position: uint32): Id<T> {
        return this.rows.pool.at(run, position);
    }
    operation(block: Block, position: uint32): OperationId {
        return this.rows.operation(block, position);
    }
    row(id: Id<OperationRow>): OperationRow {
        return this.rows.operations.at(id);
    }
    slot(id: Id<Slot>): Slot {
        return this.rows.slots.at(id);
    }
    place(id: Id<Place>): Place {
        return this.rows.places.at(id);
    }
    step(id: Id<Step>): Step {
        return this.rows.steps.at(id);
    }
    taken(id: Id<Taken>): Taken {
        return this.rows.taken.at(id);
    }
    member(id: Id<MemberField>): MemberField {
        return this.rows.members.at(id);
    }
    capture(id: Id<Capture>): Capture {
        return this.rows.captures.at(id);
    }
    element(id: Id<NamedElement>): NamedElement {
        return this.rows.elements.at(id);
    }
    slotCount(): uint32 {
        return this.rows.slots.count();
    }
    operationCount(): uint32 {
        return this.rows.operations.count();
    }
    scopeCount(): uint32 {
        return this.rows.scopes.count();
    }
    loopCount(): uint32 {
        return this.rows.loops.count();
    }
    placeCount(): uint32 {
        return this.rows.places.count();
    }
}

// Internal row access for readers shared with the builder before it has completed a Body.
export function bodyRows(body: Body | BodyRows): borrow<BodyRows, body> {
    if (is<Body>(body)) {
        return body.rows;
    }
    return body;
}
