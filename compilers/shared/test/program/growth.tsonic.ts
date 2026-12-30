import { AppendRange, Construct, Interpolate } from "../../src/core/bodies/expressions.js";
import { Child, type Structure } from "../../src/core/bodies/links.js";
import { Store, StorePoints } from "../../src/core/bodies/statements.js";
import { BodyStamp, ExpressionRef, type Phase, Point, StatementRef } from "../../src/core/bodies/structure.js";
import { Verified } from "../../src/core/bodies/verified.js";
import { type borrow, Error, is, type uint32 } from "../../src/platform/core.js";
import { type List, rowAt, rowCount } from "../../src/platform/list.js";
import { appendText, createText, finishText } from "../../src/platform/unicode.js";
import { type Program, siteOf, type SourceSite } from "../../src/program/rows/program.js";
import { Growth } from "../../src/program/targets/control/growth.js";

// A text takes its permission where its first part is copied, or at the old value of a compound store.
function textGrant(growth: Growth, tree: Structure, id: ExpressionRef, first: Child): StatementRef | null {
    const phases: borrow<List<Phase>> = rowAt(tree.expressions, first.expression.position).site.phases;
    for (let i: uint32 = 0; i < rowCount(phases); i += 1) {
        const direct = growth.at(new Point(first.expression, i));
        if (direct !== null) {
            return direct;
        }
    }
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const row = rowAt(tree.statements, i);
        const previous = is<Store<Child>>(row.kind) ? row.kind.previous : null;
        const node = previous === null ? null : previous.old.node;
        if (previous !== null && is<ExpressionRef>(node) && node.position === id.position) {
            return growth.at(previous.old);
        }
    }
    return null;
}

export function growthTrace(program: Program, foreign: boolean): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    const tree = code.body.structure();
    const selected = new BodyStamp(tree.owner.serial + 1);
    const growth = new Growth(code, selected);
    let trace = createText();
    let published: uint32 = 0;
    let named: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        const expression = new ExpressionRef(foreign ? selected : tree.owner, i);
        for (let j: uint32 = 0; j < rowCount(row.site.phases); j += 1) {
            const target = growth.at(new Point(expression, j));
            if (target !== null) {
                const statement = rowAt(tree.statements, target.position);
                if (target.owner.serial !== selected.serial || !is<Store<Child>>(statement.kind)) {
                    throw new Error("Wrong selected destination");
                }
                published += 1;
            }
        }
        if (is<Construct<Child>>(row.kind)) {
            for (let j: uint32 = 0; j < rowCount(row.kind.parts); j += 1) {
                const part = rowAt(row.kind.parts, j);
                if (is<AppendRange<Child>>(part)) {
                    const target = growth.at(part.install);
                    if (target !== null) {
                        named += 1;
                    }
                    appendText(trace, target === null ? "-" : "+");
                }
            }
        }
        if (is<Interpolate<Child>>(row.kind) && rowCount(row.kind.parts) !== 0) {
            const target = textGrant(growth, tree, expression, rowAt(row.kind.parts, 0));
            if (target !== null) {
                named += 1;
            }
            appendText(trace, target === null ? "=" : "*");
        }
    }
    if (published !== named) {
        throw new Error("Growth outside a spread installation or the first part of a text");
    }
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const statement = rowAt(tree.statements, i);
        for (let j: uint32 = 0; j < rowCount(statement.site.phases); j += 1) {
            if (growth.at(new Point(new StatementRef(tree.owner, i), j)) !== null) {
                throw new Error("Statement took a spread permission");
            }
        }
    }
    return finishText(trace);
}

export function storeRange(program: Program): SourceSite {
    const tree = program.instance(program.entry(0).instance).code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const row = rowAt(tree.statements, i);
        if (is<Store<Child>>(row.kind)) {
            return siteOf(program, row.site.origin);
        }
    }
    throw new Error("Missing store");
}

import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { type ConstructionPart, Read } from "../../src/core/bodies/expressions.js";
import { Sequence } from "../../src/core/bodies/statements.js";
import {
    Activate,
    BodyStamps,
    Complete,
    Enter,
    Install,
    Observe,
    SelectPlace,
} from "../../src/core/bodies/structure.js";
import type { LivePlace, Start, Waiting } from "../../src/core/bodies/release.js";
import {
    Direct,
    Facts,
    neverFails,
    Prefix,
    type PrefixSource,
    OperationFacts,
    Outcome,
    type Use,
} from "../../src/core/bodies/verified.js";
import { Call } from "../../src/core/operations/call.js";
import { listAppend, ListAction, MachineTarget } from "../../src/core/operations/machine.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import { Copy, Write } from "../../src/core/operations/transfer.js";
import { Join } from "../../src/core/operations/build.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import type { Taken } from "../../src/core/storage/place.js";
import { type BodyPool, Run, type VerifiedPool } from "../../src/core/storage/run.js";
import { SlotName } from "../../src/core/storage/slot.js";
import { move } from "../../src/platform/core.js";
import { appendRow, createList } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { ownedPassing, readPassing, type TypeRow } from "../../src/types/rows/type-rows.js";

// Isolate the projection from verification. Vary only the recorded links and
// the supplied proof. No position can be inferred from an adjacent operation.
export function growthLink(change: uint32): boolean {
    let stamps = new BodyStamps();
    const owner = stamps.next();
    const selected = stamps.next();
    const at = new Origin(new Id<Node>(0), roleWritten);
    const type = new Id<TypeRow>(0);
    let b = new Builder(owner);
    const xs = b.input(type, ownedPassing, new SlotName("xs", at));
    const rootScope = b.root;
    const scope = b.scopeRef(rootScope);
    const receiver = b.temporary(type, rootScope);
    const input = b.binding(xs);
    const output = b.binding(receiver);
    const root = b.statement(at);
    const start = b.point(new Enter());
    const store = b.statement(at);
    const place = b.expression(at, type);
    b.endExpression(place, new Read(input, null));
    const destination = b.place(xs);
    b.destination(destination);
    const select = b.point(new SelectPlace());
    const list = b.expression(at, type);
    const read = b.expression(at, type);
    b.endExpression(read, new Read(input, null));
    const first = b.point(new Install());
    const other = b.point(new Install());
    const finish = b.point(new Complete());
    let ids = new IdList<OperationRow>();
    const append = new Call(null, new MachineTarget(new ListAction(listAppend), type), new Run<Taken, BodyPool>(0, 0));
    const op = b.append(ids, at, append, change === 1 ? other : first);
    let parts = createList<ConstructionPart<Child>>();
    appendRow<ConstructionPart<Child>>(
        parts,
        new AppendRange<Child>(new Child(read, readPassing, first, null, null), 0, first, true),
    );
    b.endExpression(list, new Construct<Child>(output, move(parts), finish));
    const replace = b.point(new Activate());
    const install = b.point(new Install());
    const write = new Write(destination, receiver, null);
    b.append(ids, at, write, change === 2 ? replace : install);
    b.endStatement(
        store,
        new Store<Child>(
            new Child(place, ownedPassing, select, null, null),
            new Child(list, ownedPassing, replace, null, null),
            new StorePoints(replace, install),
            null,
            null,
        ),
    );
    let children = createList<StatementRef>();
    appendRow(children, store);
    const end = b.point(new Complete());
    b.endStatement(root, new Sequence(scope, move(children), start, end));
    const block = b.rows.block(ids);
    const body = move(b).finish(block, null);
    let facts = new Facts(neverFails);
    for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
        const reached = i === op.position || change !== 5;
        facts.operations.append(
            new OperationFacts(
                new Outcome(reached, false, reached),
                new Run<Start, VerifiedPool>(0, 0),
                new Run<LivePlace, VerifiedPool>(0, 0),
                new Run<Waiting, VerifiedPool>(0, 0),
                new Run<Use, VerifiedPool>(0, 0),
            ),
        );
    }
    const step = facts.prefixes.add(new Prefix(op, new Run<PrefixSource, VerifiedPool>(0, 0), change !== 3));
    let rows = new IdList<Prefix>();
    rows.append(step);
    if (change === 4) {
        rows.append(step);
    }
    facts.prefix.append(new Run<Prefix, VerifiedPool>(0, 0));
    const run = facts.pool.run(rows);
    facts.prefix.append(run);
    const code = new Verified(move(body), move(facts));
    const growth = new Growth(code, selected);
    const target = growth.at(first);
    if (change === 3 || change === 5) {
        return target === null;
    }
    return (
        target !== null &&
        target.position === store.position &&
        target.owner.serial === selected.serial &&
        growth.at(other) === null &&
        growth.at(install) === null
    );
}

// The same for a text. The proof names a copy, and only the first part of the text may own it.
export function textLink(change: uint32): boolean {
    let stamps = new BodyStamps();
    const owner = stamps.next();
    const selected = stamps.next();
    const at = new Origin(new Id<Node>(0), roleWritten);
    const type = new Id<TypeRow>(0);
    let b = new Builder(owner);
    const s = b.input(type, ownedPassing, new SlotName("s", at));
    const rootScope = b.root;
    const scope = b.scopeRef(rootScope);
    const old = b.temporary(type, rootScope);
    const joined = b.temporary(type, rootScope);
    const input = b.binding(s);
    const root = b.statement(at);
    const start = b.point(new Enter());
    const store = b.statement(at);
    const place = b.expression(at, type);
    b.endExpression(place, new Read(input, null));
    const destination = b.place(s);
    b.destination(destination);
    const select = b.point(new SelectPlace());
    let ids = new IdList<OperationRow>();
    const text = b.expression(at, type);
    const first = b.expression(at, type);
    const observe = b.point(new Observe());
    const later = b.point(new Observe());
    const copy = b.append(ids, at, new Copy(old, destination), change === 1 ? later : observe);
    b.endExpression(first, new Read(input, null));
    const second = b.expression(at, type);
    const other = b.point(new Observe());
    b.endExpression(second, new Read(input, null));
    let values = new IdList<Taken>();
    values.append(b.rows.taken.add(old));
    const complete = b.point(new Complete());
    const run = b.rows.pool.run(values);
    const join = b.append(ids, at, new Join(joined, run), complete);
    let parts = createList<Child>();
    const own = new Child(first, readPassing, observe, null, null);
    const foreign = new Child(second, readPassing, other, null, null);
    if (change === 2) {
        appendRow(parts, foreign);
        appendRow(parts, own);
    } else if (change !== 4) {
        appendRow(parts, own);
        appendRow(parts, foreign);
    }
    b.endExpression(text, new Interpolate<Child>(move(parts)));
    const replace = b.point(new Activate());
    const install = b.point(new Install());
    b.append(ids, at, new Write(destination, joined, null), install);
    b.endStatement(
        store,
        new Store<Child>(
            new Child(place, ownedPassing, select, null, null),
            new Child(text, ownedPassing, replace, null, null),
            new StorePoints(replace, install),
            null,
            null,
        ),
    );
    let children = createList<StatementRef>();
    appendRow(children, store);
    const end = b.point(new Complete());
    b.endStatement(root, new Sequence(scope, move(children), start, end));
    const block = b.rows.block(ids);
    const body = move(b).finish(block, null);
    let facts = new Facts(neverFails);
    for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
        facts.operations.append(
            new OperationFacts(
                new Outcome(true, false, true),
                new Run<Start, VerifiedPool>(0, 0),
                new Run<LivePlace, VerifiedPool>(0, 0),
                new Run<Waiting, VerifiedPool>(0, 0),
                new Run<Use, VerifiedPool>(0, 0),
            ),
        );
    }
    let sources = new IdList<PrefixSource>();
    sources.append(facts.sources.add(new Direct(copy)));
    const behind = facts.pool.run(sources);
    let rows = new IdList<Prefix>();
    rows.append(facts.prefixes.add(new Prefix(join, behind, false)));
    rows.append(facts.prefixes.add(new Prefix(copy, new Run<PrefixSource, VerifiedPool>(0, 0), change !== 3)));
    facts.prefix.append(new Run<Prefix, VerifiedPool>(0, 0));
    facts.prefix.append(new Run<Prefix, VerifiedPool>(0, 0));
    const steps = facts.pool.run(rows);
    facts.prefix.append(steps);
    const code = new Verified(move(body), move(facts));
    const growth = new Growth(code, selected);
    const target = growth.at(observe);
    if (change === 3) {
        return target === null;
    }
    return (
        target !== null &&
        target.position === store.position &&
        target.owner.serial === selected.serial &&
        growth.at(other) === null &&
        growth.at(complete) === null &&
        growth.at(install) === null
    );
}
