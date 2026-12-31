// Isolated proof-stage tests supply their own operations. Record the links
// while writing them, including deliberately malformed proof inputs. This
// helper has no knowledge of the control graph or of selected programs.
import { Id } from "../../src/base/identity/id.js";
import { Body, BodyRows, type Result } from "../../src/core/bodies/body.js";
import { type Builder } from "../../src/core/bodies/builder.js";
import { type ExpressionRow, Link, Local, ScopeRow, Site, StatementRow } from "../../src/core/bodies/links.js";
import { Sequence } from "../../src/core/bodies/statements.js";
import {
    BindingRef,
    BodyStamps,
    Enter,
    Leave,
    type Phase,
    Point,
    ProofOnly,
    ScopeRef,
    StatementRef,
} from "../../src/core/bodies/structure.js";
import type { OperationId, OperationRow } from "../../src/core/operations/operation.js";
import type { Block } from "../../src/core/storage/block.js";
import { ScopeMark } from "../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import type { BodyPool, Run } from "../../src/core/storage/run.js";
import type { Slot } from "../../src/core/storage/slot.js";
import { move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";

// For a standalone test with exactly one draft.
export function proofRows(): BodyRows {
    let stamps = new BodyStamps();
    return new BodyRows(stamps.next());
}

export function proofOperation(rows: mut<BodyRows>, row: OperationRow): OperationId {
    const point = new Point(new StatementRef(rows.owner, 0), 1);
    const link = new Link(point, rows.nextOrdinal(point));
    return rows.record(row, link);
}

export function proofBody(
    rows: owned<BodyRows>,
    inputs: Run<Slot, BodyPool>,
    captures: Run<Slot, BodyPool>,
    result: Result | null,
    block: Block,
): Body {
    const owner = rows.owner;
    const root = new StatementRef(owner, 0);
    const scope = new ScopeRef(owner, 0);
    if (rows.scopes.count() === 0) {
        rows.scopes.add(new ScopeMark());
    }
    let scopes = createList<ScopeRow>();
    for (let i: uint32 = 0; i < rows.scopes.count(); i += 1) {
        appendRow(scopes, new ScopeRow(new ScopeRef(owner, i), i === 0 ? null : scope, new Id<ScopeMark>(i)));
    }
    let locals = createList<Local>();
    for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
        const slot = new Id<Slot>(i);
        const data = rows.slots.at(slot);
        const name = data.name;
        const place = new ScopeRef(owner, data.scope.position);
        appendRow(locals, new Local(new BindingRef(owner, i), null, name === null ? null : name.text, place, slot));
    }
    let phases = createList<Phase>();
    appendRow<Phase>(phases, new Enter());
    appendRow<Phase>(phases, new ProofOnly());
    appendRow<Phase>(phases, new Leave());
    const site = new Site(new Origin(new Id<Node>(0), roleWritten), move(phases));
    const sequence = new Sequence(scope, createList<StatementRef>(), new Point(root, 0), new Point(root, 2));
    let statements = createList<StatementRow>();
    appendRow(statements, new StatementRow(move(site), move(sequence), null));
    rows.seal(root, move(statements), createList<ExpressionRow>(), move(locals), move(scopes));
    return new Body(move(rows), inputs, captures, result, block);
}

export class ProofScope {
    readonly root: StatementRef;
    readonly point: Point;
    private readonly enter: Point;

    constructor(builder: mut<Builder>, origin: Origin) {
        this.root = builder.statement(origin);
        this.enter = builder.point(new Enter());
        this.point = builder.point(new ProofOnly());
    }

    close(builder: mut<Builder>): void {
        const scope = builder.scopeRef(builder.root);
        const leave = builder.point(new Leave());
        builder.endStatement(this.root, new Sequence(scope, createList<StatementRef>(), this.enter, leave));
    }
}
