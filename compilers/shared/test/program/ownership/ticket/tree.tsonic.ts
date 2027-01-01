// Write the Ticket examples alongside their fixed operation numbers. Each
// call, wait and exit supplies its own link when the proof is written.
import { Id } from "../../../../src/base/identity/id.js";
import type { BodyRows } from "../../../../src/core/bodies/body.js";
import { CallPoints, Call as Invocation, Wait } from "../../../../src/core/bodies/expressions.js";
import {
    Child,
    ExpressionRow,
    Link,
    Local,
    Pause,
    ScopeRow,
    Site,
    StatementRow,
} from "../../../../src/core/bodies/links.js";
import {
    LoopControl,
    LoopTest,
    Evaluate,
    Loop,
    Protected,
    ProtectedOffers,
    ProtectedParts,
    ReturnValue,
    Sequence,
} from "../../../../src/core/bodies/statements.js";
import {
    Acquire,
    BindingRef,
    type BodyStamp,
    Close,
    Complete,
    Enter,
    ExpressionRef,
    Handoff,
    Invoke,
    Observe,
    Leave,
    type Phase,
    Point,
    ProofOnly,
    Resume,
    ScopeRef,
    StatementRef,
    Suspend,
    Test,
} from "../../../../src/core/bodies/structure.js";
import type { Target } from "../../../../src/core/operations/call.js";
import { type OperationId, type OperationRow } from "../../../../src/core/operations/operation.js";
import type { ExternalKey } from "../../../../src/core/storage/key.js";
import type { ScopeMark } from "../../../../src/core/storage/marks.js";
import type { Origin } from "../../../../src/core/storage/origin.js";
import type { Slot } from "../../../../src/core/storage/slot.js";
import { move, type mut, type owned, type uint32 } from "../../../../src/platform/core.js";
import { appendRow, createList, type List, rowCount } from "../../../../src/platform/list.js";
import { ownedPassing, type TypeId } from "../../../../src/types/rows/type-rows.js";

export function record(rows: mut<BodyRows>, row: OperationRow, point: Point): OperationId {
    const link = new Link(point, rows.nextOrdinal(point));
    return rows.record(row, link);
}

export class TicketTree {
    private readonly owner: BodyStamp;
    private protecting: StatementRef | null;
    private statements: List<StatementRow>;
    private expressions: List<ExpressionRow>;
    private scopes: List<ScopeRow>;

    constructor(owner: BodyStamp) {
        this.owner = owner;
        this.protecting = null;
        this.statements = createList<StatementRow>();
        this.expressions = createList<ExpressionRow>();
        this.scopes = createList<ScopeRow>();
    }

    scope(this: mut<TicketTree>, parent: ScopeRef | null): ScopeRef {
        const id = new ScopeRef(this.owner, rowCount(this.scopes));
        appendRow(this.scopes, new ScopeRow(id, parent, new Id<ScopeMark>(id.position)));
        return id;
    }

    call(this: mut<TicketTree>, origin: Origin, target: Id<ExternalKey>, type: TypeId, tested: boolean): ExpressionRef {
        const id = new ExpressionRef(this.owner, rowCount(this.expressions));
        let phases = createList<Phase>();
        appendRow<Phase>(phases, new Handoff());
        appendRow<Phase>(phases, new Invoke());
        appendRow<Phase>(phases, new Observe());
        if (tested) {
            appendRow<Phase>(phases, new Test());
        }
        const kind = new Invocation<Child, Target>(
            target,
            null,
            null,
            createList<Child>(),
            new CallPoints(new Point(id, 0), new Point(id, 1), null),
        );
        appendRow(this.expressions, new ExpressionRow(new Site(origin, move(phases)), type, move(kind)));
        return id;
    }

    wait(this: mut<TicketTree>, origin: Origin, task: ExpressionRef, type: TypeId): ExpressionRef {
        const id = new ExpressionRef(this.owner, rowCount(this.expressions));
        let phases = createList<Phase>();
        appendRow<Phase>(phases, new ProofOnly());
        appendRow<Phase>(phases, new Acquire());
        appendRow<Phase>(phases, new Suspend());
        appendRow<Phase>(phases, new Resume());
        appendRow<Phase>(phases, new Close());
        appendRow<Phase>(phases, new Observe());
        const input = new Child(task, ownedPassing, new Point(id, 1), null, null);
        const pause = new Pause(new Point(id, 2), new Point(id, 3), new Point(id, 4));
        const kind = new Wait<Child, Pause>(input, pause);
        appendRow(this.expressions, new ExpressionRow(new Site(origin, move(phases)), type, move(kind)));
        return id;
    }

    use(this: mut<TicketTree>, origin: Origin, input: ExpressionRef, returns: boolean): StatementRef {
        const id = new StatementRef(this.owner, rowCount(this.statements));
        let phases = createList<Phase>();
        appendRow<Phase>(phases, returns ? new Leave() : new Complete());
        const child = new Child(input, ownedPassing, new Point(id, 0), null, null);
        const site = new Site(origin, move(phases));
        if (returns) {
            appendRow(
                this.statements,
                new StatementRow(move(site), new ReturnValue<Child>(child, child.take, null), null),
            );
        } else {
            appendRow(this.statements, new StatementRow(move(site), new Evaluate<Child>(child), null));
        }
        return id;
    }

    sequence(
        this: mut<TicketTree>,
        origin: Origin,
        scope: ScopeRef,
        first: StatementRef,
        second: StatementRef | null,
    ): StatementRef {
        const id = new StatementRef(this.owner, rowCount(this.statements));
        let phases = createList<Phase>();
        appendRow<Phase>(phases, new Enter());
        appendRow<Phase>(phases, new ProofOnly());
        appendRow<Phase>(phases, new Leave());
        let children = createList<StatementRef>();
        appendRow(children, first);
        if (second !== null) {
            appendRow(children, second);
        }
        const kind = new Sequence(scope, move(children), new Point(id, 0), new Point(id, 2));
        appendRow(this.statements, new StatementRow(new Site(origin, move(phases)), move(kind), null));
        return id;
    }

    loop(this: mut<TicketTree>, origin: Origin, test: ExpressionRef, body: StatementRef): StatementRef {
        const id = new StatementRef(this.owner, rowCount(this.statements));
        let phases = createList<Phase>();
        appendRow<Phase>(phases, new ProofOnly());
        appendRow<Phase>(phases, new Resume());
        appendRow<Phase>(phases, new Leave());
        appendRow<Phase>(phases, new Leave());
        const decision = new Point(test, 3);
        const input = new Child(test, ownedPassing, decision, decision, null);
        const kind = new Loop<Child>(
            null,
            input,
            new LoopTest(false, new Point(id, 2)),
            new LoopControl(body, new Point(id, 1), new Point(id, 3), null),
            null,
        );
        appendRow(this.statements, new StatementRow(new Site(origin, move(phases)), move(kind), null));
        return id;
    }

    protect(this: mut<TicketTree>, origin: Origin, body: StatementRef, last: StatementRef): StatementRef {
        const id = new StatementRef(this.owner, rowCount(this.statements));
        let phases = createList<Phase>();
        appendRow<Phase>(phases, new Enter());
        appendRow<Phase>(phases, new Complete());
        this.protecting = id;
        const parts = new ProtectedParts(body, null, last, new BindingRef(this.owner, 2));
        const kind = new Protected(parts, new ProtectedOffers(false, false), new Point(id, 1));
        appendRow(this.statements, new StatementRow(new Site(origin, move(phases)), kind, null));
        return id;
    }

    seal(this: owned<TicketTree>, rows: mut<BodyRows>, root: StatementRef): void {
        let locals = createList<Local>();
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
            const slot = new Id<Slot>(i);
            const data = rows.slots.at(slot);
            const scope = new ScopeRef(this.owner, data.scope.position);
            const binding = new BindingRef(this.owner, i);
            appendRow(locals, new Local(binding, i === 2 ? this.protecting : null, scope, slot));
        }
        const noStatements = createList<StatementRow>();
        const statements = move(this.statements);
        this.statements = move(noStatements);
        const noExpressions = createList<ExpressionRow>();
        const expressions = move(this.expressions);
        this.expressions = move(noExpressions);
        const noScopes = createList<ScopeRow>();
        const scopes = move(this.scopes);
        this.scopes = move(noScopes);
        rows.seal(root, move(statements), move(expressions), move(locals), move(scopes));
    }
}
