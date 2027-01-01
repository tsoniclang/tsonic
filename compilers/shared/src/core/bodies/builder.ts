import { Choose } from "../operations/control.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Error, is, type ImplicitlyCopyable, type mut, type owned, type uint32, move } from "../../platform/core.js";
import {
    appendRow,
    createList,
    editRow,
    swapRows,
    replaceRow,
    type List,
    popRow,
    rowAt,
    rowCount,
} from "../../platform/list.js";
import {
    Acquire,
    BindingRef,
    type BodyStamp,
    ExpressionRef,
    type Occurrence,
    Observe,
    type Phase,
    Point,
    ScopeRef,
    StatementRef,
    Test,
    sameNode,
} from "./structure.js";
import {
    type Child,
    ExpressionRow,
    Link,
    Local,
    type OpenQuotation,
    type OpenScalar,
    type Pause,
    ScopeRow,
    Site,
    StatementRow,
} from "./links.js";
import { Sequence, type StatementKind } from "./statements.js";
import type { ExpressionKind } from "./expressions.js";
import type { Target } from "../operations/call.js";
import type { Block } from "../storage/block.js";
import { Body, BodyRows, type Result } from "./body.js";
import { LoopMark, ScopeMark, type LoopId, type ScopeId } from "../storage/marks.js";
import { type Operation, type OperationId, OperationRow } from "../operations/operation.js";
import type { Origin } from "../storage/origin.js";
import { Place, type PlaceId, type Step } from "../storage/place.js";
import { Run, type BodyPool } from "../storage/run.js";
import {
    CaptureSlot,
    constantSlot,
    InputSlot,
    localSlot,
    loopSlot,
    resultSlot,
    Slot,
    type SlotId,
    type SlotName,
    temporarySlot,
} from "../storage/slot.js";
import { ownedPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";

// Entry fixes the final position. Completion appends to the one owned list.
// Move the ready prefix into position as it becomes available. The two
// temporary inverse maps keep every exchange constant time, even for a deep tree.
class Column<Row> {
    private rows: List<Row>;
    // Physical position plus one, zero until the corresponding site closes.
    private locations: Uint32Vector;
    private destinations: Uint32Vector;
    private ready: uint32;

    constructor() {
        this.rows = createList<Row>();
        this.locations = new Uint32Vector(0xffff_ffff);
        this.destinations = new Uint32Vector(0xffff_ffff);
        this.ready = 0;
    }

    count(): uint32 {
        return this.locations.count();
    }

    reserve(this: mut<Column<Row>>): uint32 {
        const position = this.count();
        this.locations.append(0);
        return position;
    }

    put(this: mut<Column<Row>>, position: uint32, row: owned<Row>): void {
        appendRow(this.rows, move(row));
        this.destinations.append(position);
        this.locations.replace(position, rowCount(this.rows));
        while (this.ready < this.count()) {
            const stored = this.locations.at(this.ready);
            if (stored === 0) {
                break;
            }
            const index = stored - 1;
            if (index !== this.ready) {
                const other = this.destinations.at(this.ready);
                swapRows(this.rows, this.ready, index);
                this.destinations.replace(index, other);
                this.locations.replace(other, stored);
            }
            this.ready += 1;
        }
    }

    take(this: owned<Column<Row>>): List<Row> {
        if (this.count() !== this.ready || this.ready !== rowCount(this.rows)) {
            throw new Error("Body has unfinished occurrences");
        }
        const empty = createList<Row>();
        const result = move(this.rows);
        this.rows = move(empty);
        return move(result);
    }
}

class OpenSite {
    readonly node: Occurrence;
    readonly origin: Origin;
    readonly type: TypeId | null;
    phases: List<Phase>;
    destination: PlaceId | null;
    private observed: boolean;

    constructor(node: Occurrence, origin: Origin, type: TypeId | null) {
        this.node = node;
        this.origin = origin;
        this.type = type;
        this.phases = createList<Phase>();
        this.destination = null;
        this.observed = false;
    }

    add(this: mut<OpenSite>, phase: owned<Phase>): Point {
        const point = new Point(this.node, rowCount(this.phases));
        const observed = is<Observe>(phase);
        appendRow(this.phases, move(phase));
        if (observed) {
            this.observed = true;
        }
        return point;
    }

    observe(this: mut<OpenSite>): void {
        if (!this.observed) {
            this.add(new Observe());
        }
    }

    close(this: owned<OpenSite>): Site {
        const emptyPhases = createList<Phase>();
        const phases = move(this.phases);
        this.phases = move(emptyPhases);
        return new Site(this.origin, move(phases));
    }
}

// Only the direct parent may append the choice after its arms close.
class Decision {
    readonly owner: Occurrence;
    readonly phase: uint32;

    constructor(owner: Occurrence, phase: uint32) {
        this.owner = owner;
        this.phase = phase;
    }
}

export class LocalDeclaration implements ImplicitlyCopyable {
    readonly name: SlotName | null;
    readonly scope: ScopeId;
    readonly mutable: boolean;
    readonly declaration: StatementRef;

    constructor(name: SlotName | null, scope: ScopeId, mutable: boolean, declaration: StatementRef) {
        this.name = name;
        this.scope = scope;
        this.mutable = mutable;
        this.declaration = declaration;
    }
}

// Input order and block order are independent of when lowering needs a new slot.
export class Builder {
    rows: BodyRows;
    private inputs: IdList<Slot>;
    private captures: IdList<Slot>;
    readonly root: ScopeId;

    private open: List<OpenSite>;
    private statements: Column<StatementRow>;
    private expressions: Column<ExpressionRow>;
    private bindings: List<Local>;
    private scopes: List<ScopeRow>;
    private decisions: List<Decision | null>;
    private outstanding: uint32;

    constructor(owner: BodyStamp) {
        let rows = new BodyRows(owner);
        this.root = rows.scopes.add(new ScopeMark());
        this.rows = move(rows);
        this.inputs = new IdList<Slot>();
        this.captures = new IdList<Slot>();
        this.open = createList<OpenSite>();
        this.statements = new Column<StatementRow>();
        this.expressions = new Column<ExpressionRow>();
        this.bindings = createList<Local>();
        let scopes = createList<ScopeRow>();
        appendRow(scopes, new ScopeRow(new ScopeRef(owner, 0), null, this.root));
        this.scopes = move(scopes);
        this.decisions = createList<Decision | null>();
        this.outstanding = 0;
    }

    statement(this: mut<Builder>, origin: Origin): StatementRef {
        if (rowCount(this.open) === 0 && this.statements.count() !== 0) {
            throw new Error("Second root statement");
        }
        const id = new StatementRef(this.rows.owner, this.statements.reserve());
        appendRow(this.open, new OpenSite(id, origin, null));
        return id;
    }

    expression(this: mut<Builder>, origin: Origin, type: TypeId): ExpressionRef {
        if (rowCount(this.open) === 0) {
            throw new Error("Expression outside a body");
        }
        const id = new ExpressionRef(this.rows.owner, this.expressions.reserve());
        appendRow<Decision | null>(this.decisions, null);
        appendRow(this.open, new OpenSite(id, origin, type));
        return id;
    }

    private top(): uint32 {
        const count = rowCount(this.open);
        if (count === 0) {
            throw new Error("No open occurrence");
        }
        return count - 1;
    }

    destination(this: mut<Builder>, place: PlaceId): void {
        const top = this.top();
        let current = editRow(this.open, top);
        if (!is<StatementRef>(current.node) || current.destination !== null) {
            throw new Error("Expected one destination on an open statement");
        }
        current.destination = place;
    }

    point(this: mut<Builder>, phase: owned<Phase>): Point {
        const index = this.top();
        let current = editRow(this.open, index);
        return current.add(move(phase));
    }

    phaseCount(): uint32 {
        return rowCount(rowAt(this.open, this.top()).phases);
    }

    acquisition(after: Point | null): Point | null {
        const site = rowAt(this.open, this.top());
        for (let i: uint32 = after === null ? 0 : after.phase + 1; i < rowCount(site.phases); i += 1) {
            if (is<Acquire>(rowAt(site.phases, i))) {
                return new Point(site.node, i);
            }
        }
        return null;
    }

    decision(this: mut<Builder>): Point {
        const id = rowAt(this.open, this.top()).node;
        if (!is<ExpressionRef>(id) || rowAt(this.decisions, id.position) !== null) {
            throw new Error("Expected a new controlling expression");
        }
        const top = this.top();
        editRow(this.open, top).observe();
        const point = this.point(new Test());
        const parent = rowAt(this.open, this.top() - 1).node;
        replaceRow<Decision | null>(this.decisions, id.position, new Decision(parent, point.phase));
        this.outstanding += 1;
        return point;
    }

    endStatement(this: mut<Builder>, id: StatementRef, kind: owned<StatementKind<Child, Pause, Point>>): void {
        if (!sameNode(id, rowAt(this.open, this.top()).node) || (id.position === 0 && !is<Sequence>(kind))) {
            throw new Error("Unexpected statement completion");
        }
        let current = popRow(this.open);
        const destination = current.destination;
        this.statements.put(id.position, new StatementRow(move(current).close(), move(kind), destination));
    }

    endExpression(
        this: mut<Builder>,
        id: ExpressionRef,
        kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation>,
    ): void {
        if (!sameNode(id, rowAt(this.open, this.top()).node)) {
            throw new Error("Unexpected expression completion");
        }
        let current = popRow(this.open);
        const type = current.type;
        if (type === null) {
            throw new Error("Missing expression type");
        }
        current.observe();
        this.expressions.put(id.position, new ExpressionRow(move(current).close(), type, move(kind)));
    }

    scope(this: mut<Builder>, parent: ScopeId): ScopeId {
        const enclosing = this.scopeRef(parent);
        const proof = this.rows.scopes.add(new ScopeMark());
        appendRow(this.scopes, new ScopeRow(new ScopeRef(this.rows.owner, proof.position), enclosing, proof));
        return proof;
    }

    scopeRef(scope: ScopeId): ScopeRef {
        return rowAt(this.scopes, scope.position).scope;
    }

    binding(slot: SlotId): BindingRef {
        return rowAt(this.bindings, slot.position).binding;
    }

    private allocate(this: mut<Builder>, slot: Slot, declaration: StatementRef | null): SlotId {
        if (
            declaration !== null &&
            (declaration.owner.serial !== this.rows.owner.serial || declaration.position >= this.statements.count())
        ) {
            throw new Error("Invalid declaring statement");
        }
        const scope = this.scopeRef(slot.scope);
        const id = this.rows.slots.add(slot);
        const ref = new BindingRef(this.rows.owner, id.position);
        appendRow(this.bindings, new Local(ref, declaration, scope, id));
        return id;
    }

    loop(this: mut<Builder>): LoopId {
        return this.rows.loops.add(new LoopMark());
    }

    input(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        const role = new InputSlot(this.inputs.count());
        const slot = new Slot(role, type, content, name, this.root);
        const id = this.allocate(slot, null);
        this.inputs.append(id);
        return id;
    }

    capture(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        const role = new CaptureSlot(this.captures.count());
        const capture = new Slot(role, type, content, name, this.root);
        const id = this.allocate(capture, null);
        this.captures.append(id);
        return id;
    }

    local(this: mut<Builder>, type: TypeId, content: PassingMode, local: LocalDeclaration): SlotId {
        return this.allocate(
            new Slot(local.mutable ? localSlot : constantSlot, type, content, local.name, local.scope),
            local.declaration,
        );
    }

    // For the value of the returns in one finalizer, or outside of all.
    result(this: mut<Builder>, type: TypeId, content: PassingMode): SlotId {
        const result = new Slot(resultSlot, type, content, null, this.root);
        return this.allocate(result, null);
    }

    temporary(this: mut<Builder>, type: TypeId, scope: ScopeId): SlotId {
        return this.allocate(new Slot(temporarySlot, type, ownedPassing, null, scope), null);
    }

    loan(
        this: mut<Builder>,
        type: TypeId,
        access: PassingMode,
        scope: ScopeId,
        declaration: StatementRef | null,
    ): SlotId {
        return this.allocate(new Slot(temporarySlot, type, access, null, scope), declaration);
    }

    kept(this: mut<Builder>, type: TypeId, content: PassingMode, scope: ScopeId): SlotId {
        return this.allocate(new Slot(loopSlot, type, content, null, scope), null);
    }

    place(this: mut<Builder>, slot: SlotId): PlaceId {
        const type: TypeId = this.rows.slots.at(slot).type;
        return this.rows.places.add(new Place(slot, new Run<Step, BodyPool>(0, 0), type));
    }

    append(
        this: mut<Builder>,
        block: mut<IdList<OperationRow>>,
        origin: Origin,
        operation: owned<Operation>,
        point: Point,
    ): OperationId {
        const current = rowAt(this.open, this.top());
        const node = point.node;
        if (sameNode(current.node, node)) {
            if (point.phase >= rowCount(current.phases)) {
                throw new Error("Unknown operation phase");
            }
        } else {
            if (!is<ExpressionRef>(node) || node.owner.serial !== this.rows.owner.serial || !is<Choose>(operation)) {
                throw new Error("Expected an open point or a pending decision");
            }
            const test = rowAt(this.decisions, node.position);
            if (test === null || point.phase !== test.phase || !sameNode(current.node, test.owner)) {
                throw new Error("Wrong controlling expression");
            }
            replaceRow<Decision | null>(this.decisions, node.position, null);
            this.outstanding -= 1;
        }
        const link = new Link(point, this.rows.nextOrdinal(point));
        const id = this.rows.record(new OperationRow(origin, move(operation)), link);
        block.append(id);
        return id;
    }

    finish(this: owned<Builder>, root: Block, result: Result | null): Body {
        if (rowCount(this.open) !== 0 || this.outstanding !== 0) {
            throw new Error("Unfinished body");
        }
        const inputs = this.rows.pool.run(this.inputs);
        const captures = this.rows.pool.run(this.captures);
        const owner = this.rows.owner;
        const emptyBindings = createList<Local>();
        const bindings = move(this.bindings);
        this.bindings = move(emptyBindings);
        const emptyScopes = createList<ScopeRow>();
        const scopes = move(this.scopes);
        this.scopes = move(emptyScopes);
        const emptyStatements = new Column<StatementRow>();
        const statements = move(this.statements);
        this.statements = move(emptyStatements);
        const emptyExpressions = new Column<ExpressionRow>();
        const expressions = move(this.expressions);
        this.expressions = move(emptyExpressions);
        this.rows.seal(
            new StatementRef(owner, 0),
            move(statements).take(),
            move(expressions).take(),
            move(bindings),
            move(scopes),
        );
        const emptyRows = new BodyRows(owner);
        const rows = move(this.rows);
        this.rows = move(emptyRows);
        return new Body(move(rows), inputs, captures, result, root);
    }
}
