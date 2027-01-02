import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { type Body, BodyRows, type Branch, TemplateTypes } from "../../src/core/bodies/body.js";
import { LocalDeclaration, Builder } from "../../src/core/bodies/builder.js";
import {
    AppendRange,
    ArmInstalls,
    Conditional,
    Construct,
    type ConstructionPart,
    type ExpressionKind,
    Initializer,
    Prefix,
    Read,
} from "../../src/core/bodies/expressions.js";
import { Child, type OpenScalar, type OpenQuotation, Pause, type Structure } from "../../src/core/bodies/links.js";
import {
    TraversalBounds,
    LoopControl,
    Destructure,
    Evaluate,
    Offer,
    Part,
    Producer,
    Sequence,
    type StatementKind,
    Traversal,
} from "../../src/core/bodies/statements.js";
import {
    Acquire,
    BodyStamps,
    Check,
    Convert,
    Close,
    Complete,
    Deliver,
    Enter,
    ExpressionRef,
    Handoff,
    Install,
    Observe,
    Point,
    Request,
    samePoint,
    Resume,
    StatementRef,
    Suspend,
} from "../../src/core/bodies/structure.js";
import { Ways } from "../../src/core/bodies/ways.js";
import type { Target } from "../../src/core/operations/call.js";
import { Choose } from "../../src/core/operations/control.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import { Copy } from "../../src/core/operations/transfer.js";
import { Block } from "../../src/core/storage/block.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { SlotName, type SlotId } from "../../src/core/storage/slot.js";
import { allOf, Kept } from "../../src/instances/retention/kept.js";
import { Occurrences } from "../../src/instances/occurrences.js";
import { Renumbering } from "../../src/instances/retention/renumber.js";
import type { InstanceKey, RequirementKey } from "../../src/core/storage/key.js";
import { positions, tidy, write } from "../../src/instances/tidy.js";
import { Uses } from "../../src/instances/retention/uses.js";
import { type borrow, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../src/types/rows/type-rows.js";

function at(index: uint32): Origin {
    return new Origin(new Id<Node>(index), roleWritten);
}

function read(builder: mut<Builder>, slot: SlotId, index: uint32): Child {
    const e = builder.expression(at(index), new Id<TypeRow>(1));
    const observed = builder.point(new Observe());
    const binding = builder.binding(slot);
    builder.endExpression(e, new Read(binding, null));
    return new Child(e, ownedPassing, observed, null, null);
}

function pause(builder: mut<Builder>): Pause {
    const suspend = builder.point(new Suspend());
    const resume = builder.point(new Resume());
    const close = builder.point(new Close());
    return new Pause(suspend, resume, close);
}

function translated(tree: Structure, point: Point, index: uint32, phase: uint32): boolean {
    const node = point.node;
    return (
        is<StatementRef>(node) &&
        node.owner.serial === tree.owner.serial &&
        node.position === index &&
        point.phase === phase
    );
}

// The acquisition points have the same source location. The second can fail after the first has completed.
function pattern(builder: mut<Builder>, slot: SlotId, block: mut<IdList<OperationRow>>): StatementRef {
    const statement = builder.statement(at(2));
    const source = read(builder, slot, 2);
    const place = builder.place(slot);
    const scope = builder.root;
    let parts = createList<Part<Child>>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const local = builder.local(
            new Id<TypeRow>(1),
            ownedPassing,
            new LocalDeclaration(null, scope, false, statement),
        );
        const binding = builder.binding(local);
        const acquire = builder.point(new Acquire());
        builder.append(block, at(2), new Copy(local, place), acquire);
        appendRow(parts, new Part<Child>(i, null, binding, false, acquire));
    }
    const done = builder.point(new Complete());
    const count = builder.temporary(new Id<TypeRow>(1), scope);
    const skipped = builder.temporary(new Id<TypeRow>(1), scope);
    const length = builder.binding(count);
    const rest = builder.binding(skipped);
    builder.endStatement(statement, new Destructure<Child>(source, move(parts), done, length, rest));
    return statement;
}

function offer(builder: mut<Builder>, item: SlotId): StatementRef {
    const statement = builder.statement(at(4));
    const value = read(builder, item, 4);
    const transfer = builder.point(new Handoff());
    const waiting = pause(builder);
    builder.endStatement(statement, new Offer<Child, Pause>(value, transfer, waiting));
    return statement;
}

function traversal(builder: mut<Builder>, slot: SlotId): StatementRef {
    const statement = builder.statement(at(3));
    const root = builder.root;
    const inside = builder.scope(root);
    const scope = builder.scopeRef(inside);
    const item = builder.local(new Id<TypeRow>(1), ownedPassing, new LocalDeclaration(null, inside, false, statement));
    const binding = builder.binding(item);
    const source = read(builder, slot, 3);
    const request = builder.point(new Request());
    const waiting = pause(builder);
    const deliver = builder.point(new Deliver());
    const body = builder.statement(at(4));
    const entry = builder.point(new Enter());
    let children = createList<StatementRef>();
    appendRow(children, offer(builder, item));
    const end = builder.point(new Complete());
    builder.endStatement(body, new Sequence(scope, move(children), entry, end));
    const again = builder.point(new Complete());
    const exit = builder.point(new Complete());
    const exhausted = builder.point(new Complete());
    const close = read(builder, slot, 5);
    const loop = new Traversal<Child, Pause, Point>(
        source,
        new Producer(),
        waiting,
        new TraversalBounds<Point>(request, binding, deliver, exhausted, new LoopControl(body, again, exit, null)),
        close,
    );
    builder.endStatement(statement, move(loop));
    return statement;
}

// Field numbers are deliberately opposite to installation order.
function construction(builder: mut<Builder>, slot: SlotId, ranges: boolean): StatementRef {
    const statement = builder.statement(at(5));
    const type = new Id<TypeRow>(1);
    const scope = builder.root;
    const receiver = builder.temporary(type, scope);
    const binding = builder.binding(receiver);
    const e = builder.expression(at(5), type);
    let parts = createList<ConstructionPart<Child>>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const value = read(builder, slot, 5);
        const install = builder.point(new Install());
        if (ranges) {
            appendRow<ConstructionPart<Child>>(parts, new AppendRange<Child>(value, 1 - i, install, i === 0));
        } else {
            appendRow<ConstructionPart<Child>>(parts, new Initializer<Child>(1 - i, value, install));
        }
    }
    const done = builder.point(new Complete());
    builder.endExpression(e, new Construct<Child>(binding, move(parts), done));
    builder.endStatement(statement, new Evaluate<Child>(new Child(e, ownedPassing, done, null, null)));
    return statement;
}

function composite(stamps: mut<BodyStamps>): Body {
    let builder = new Builder(stamps.next());
    const type = new Id<TypeRow>(1);
    const input = builder.input(type, ownedPassing, new SlotName("values", at(1)));
    const parent = builder.root;
    builder.scope(parent);
    builder.temporary(type, parent);
    const scope = builder.scopeRef(parent);
    let block = new IdList<OperationRow>();
    const root = builder.statement(at(1));
    const start = builder.point(new Enter());
    let children = createList<StatementRef>();
    appendRow(children, pattern(builder, input, block));
    appendRow(children, traversal(builder, input));
    appendRow(children, construction(builder, input, false));
    appendRow(children, construction(builder, input, true));
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    const code = builder.rows.block(block);
    return move(builder).finish(code, null);
}

function acquisitions(tree: Structure): boolean {
    const op: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    if (!is<Destructure<Child>>(op) || rowCount(op.parts) !== 2) {
        return false;
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const part = rowAt(op.parts, i);
        const binding = part.binding;
        const link = tree.link(new Id<OperationRow>(i));
        if (
            binding === null ||
            binding.position !== i + 1 ||
            binding.owner.serial !== tree.owner.serial ||
            !translated(tree, part.acquire, 1, i) ||
            !translated(tree, link.point, 1, i) ||
            link.position !== 0
        ) {
            return false;
        }
        const declaration = rowAt(tree.bindings, binding.position).declaration;
        if (declaration === null || declaration.position !== 1 || declaration.owner.serial !== tree.owner.serial) {
            return false;
        }
    }
    const count = op.count;
    const skipped = op.skipped;
    return (
        translated(tree, op.complete, 1, 2) &&
        count !== null &&
        count.position === 3 &&
        count.owner.serial === tree.owner.serial &&
        skipped !== null &&
        skipped.position === 4 &&
        skipped.owner.serial === tree.owner.serial
    );
}

function suspensions(tree: Structure): boolean {
    const loop: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 2).kind;
    const give: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 4).kind;
    if (!is<Traversal<Child, Pause, Point>>(loop) || !is<Offer<Child, Pause>>(give)) {
        return false;
    }
    const wait = loop.waiting;
    const parent = rowAt(tree.scopes, 1).parent;
    const item = rowAt(tree.bindings, loop.item.position);
    const close = loop.close;
    return (
        wait !== null &&
        close !== null &&
        parent !== null &&
        parent.position === 0 &&
        item.scope.position === 1 &&
        item.scope.owner.serial === tree.owner.serial &&
        loop.item.position === 5 &&
        translated(tree, loop.request, 2, 0) &&
        translated(tree, wait.suspend, 2, 1) &&
        translated(tree, wait.resume, 2, 2) &&
        translated(tree, wait.close, 2, 3) &&
        translated(tree, loop.deliver, 2, 4) &&
        translated(tree, loop.onContinue, 2, 5) &&
        translated(tree, loop.onBreak, 2, 6) &&
        translated(tree, loop.exhausted, 2, 7) &&
        close.expression.owner.serial === tree.owner.serial &&
        translated(tree, give.transfer, 4, 0) &&
        translated(tree, give.waiting.suspend, 4, 1) &&
        translated(tree, give.waiting.resume, 4, 2) &&
        translated(tree, give.waiting.close, 4, 3)
    );
}

function fields(tree: Structure): boolean {
    const evalRow: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 5).kind;
    if (!is<Evaluate<Child>>(evalRow)) {
        return false;
    }
    const id = evalRow.value.expression;
    const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
        tree.expressions,
        id.position,
    ).kind;
    if (!is<Construct<Child>>(op) || rowCount(op.parts) !== 2 || op.receiver.position !== 6) {
        return false;
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const part = rowAt(op.parts, i);
        if (!is<Initializer<Child>>(part)) {
            return false;
        }
        const node = part.install.node;
        if (
            !is<ExpressionRef>(node) ||
            node.position !== id.position ||
            node.owner.serial !== tree.owner.serial ||
            part.install.phase !== i ||
            part.position !== 1 - i ||
            part.value.expression.position !== id.position + i + 1
        ) {
            return false;
        }
    }
    return op.complete.phase === 2;
}

function ranges(tree: Structure): boolean {
    const evalRow: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 6).kind;
    if (!is<Evaluate<Child>>(evalRow)) {
        return false;
    }
    const id = evalRow.value.expression;
    const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
        tree.expressions,
        id.position,
    ).kind;
    if (!is<Construct<Child>>(op) || rowCount(op.parts) !== 2 || op.receiver.position !== 7) {
        return false;
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const part = rowAt(op.parts, i);
        if (!is<AppendRange<Child>>(part)) {
            return false;
        }
        const node = part.install.node;
        if (
            !is<ExpressionRef>(node) ||
            node.position !== id.position ||
            node.owner.serial !== tree.owner.serial ||
            part.install.phase !== i ||
            part.remaining !== 1 - i ||
            part.whole !== (i === 0) ||
            part.source.expression.position !== id.position + i + 1 ||
            part.source.expression.owner.serial !== tree.owner.serial
        ) {
            return false;
        }
    }
    return op.complete.phase === 2;
}

export function transfer(): boolean {
    let stamps = new BodyStamps();
    const body = composite(stamps);
    const kept = allOf(body);
    let before = new Ways();
    before.add(false, true, 0);
    before.add(true, false, 0);
    let after = new Ways();
    kept.project(before, after);
    const uses = new Uses(body, kept);
    const result = tidy(body, kept, uses, stamps, null);
    const tree = result.structure();
    const last = new Id<OperationRow>(1);
    return (
        tree.owner.serial !== body.structure().owner.serial &&
        rowCount(tree.bindings) === 8 &&
        rowCount(tree.scopes) === 2 &&
        after.count() === 2 &&
        after.fails(last) &&
        !after.completes(last) &&
        acquisitions(tree) &&
        suspensions(tree) &&
        fields(tree) &&
        ranges(tree)
    );
}

function ternary(stamps: mut<BodyStamps>, effect: boolean, observe: boolean): Body {
    let builder = new Builder(stamps.next());
    const type = new Id<TypeRow>(1);
    const input = builder.input(type, ownedPassing, new SlotName("flag", at(0)));
    const binding = builder.binding(input);
    const place = builder.place(input);
    const proof = builder.root;
    const scope = builder.scopeRef(proof);
    const root = builder.statement(at(0));
    const enter = builder.point(new Enter());
    const statement = builder.statement(at(1));
    const value = builder.expression(at(1), type);
    let block = new IdList<OperationRow>();
    const test = builder.expression(at(2), type);
    const take = builder.point(new Observe());
    if (effect) {
        const slot = builder.temporary(type, proof);
        builder.append(block, at(2), new Copy(slot, place), take);
    }
    const decision = builder.decision();
    builder.endExpression(test, new Read(binding, null));
    const yes = read(builder, input, 3);
    const no = read(builder, input, 4);
    const none = new Block(0, 0);
    builder.append(block, at(2), new Choose(place, none, none), decision);
    const result = builder.point(observe ? new Observe() : new Complete());
    if (observe) {
        const output = builder.temporary(type, proof);
        builder.append(block, at(1), new Copy(output, place), result);
    }
    builder.endExpression(
        value,
        new Conditional<Child>(
            new Child(test, ownedPassing, take, decision, null),
            yes,
            no,
            new ArmInstalls(null, null),
        ),
    );
    builder.endStatement(statement, new Evaluate<Child>(new Child(value, ownedPassing, result, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), enter, end));
    const code = builder.rows.block(block);
    return move(builder).finish(code, null);
}

function chosen(tree: Structure, yes: boolean, effect: boolean): boolean {
    const statement: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    if (!is<Evaluate<Child>>(statement)) {
        return false;
    }
    const value = statement.value;
    const row = rowAt(tree.expressions, value.expression.position);
    const expected: uint32 = yes ? 3 : 4;
    const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    if (!effect) {
        return is<Read>(op) && rowCount(tree.expressions) === 1 && row.site.origin.node.position === expected;
    }
    if (!is<Prefix<Child>>(op) || rowCount(op.effects) !== 1 || rowCount(tree.expressions) !== 3) {
        return false;
    }
    const before: Child = rowAt(op.effects, 0);
    return (
        before.decision === null &&
        rowAt(tree.expressions, before.expression.position).site.origin.node.position === 2 &&
        rowAt(tree.expressions, op.result.expression.position).site.origin.node.position === expected &&
        before.expression.owner.serial === tree.owner.serial &&
        op.result.expression.owner.serial === tree.owner.serial
    );
}

export function conditional(yes: boolean, effect: boolean): boolean {
    let stamps = new BodyStamps();
    const body = ternary(stamps, effect, false);
    let kept = new Kept(body.rows.operations.count());
    if (effect) {
        kept.keep(new Id<OperationRow>(0), 0);
    }
    kept.choose(new Id<OperationRow>(effect ? 1 : 0), 0, yes);
    const uses = new Uses(body, kept);
    const first = tidy(body, kept, uses, stamps, null);
    const all = allOf(first);
    const again = new Uses(first, all);
    const second = tidy(first, all, again, stamps, null);
    return chosen(first.structure(), yes, effect) && chosen(second.structure(), yes, effect);
}

// Attach the declared types of this selected body, as the application does before a second trim.
function selectedPhases(body: Body, kept: Kept, stamps: mut<BodyStamps>): Body {
    const uses = new Uses(body, kept);
    const numbers = new Renumbering(body.rows, uses, kept);
    const rows = new BodyRows(stamps.next());
    const ids = new Occurrences(body, rows, numbers);
    const source = positions(body, uses, ids);
    let result = write(body, uses, null, move(rows), ids);
    let types = new IdList<TypeRow>();
    let calls = createList<InstanceKey | RequirementKey | null>();
    for (let i: uint32 = 0; i < rowCount(result.structure().expressions); i += 1) {
        types.append(rowAt(result.structure().expressions, i).type);
        appendRow<InstanceKey | RequirementKey | null>(calls, null);
    }
    let template = new TemplateTypes(
        body,
        0,
        createList<Branch>(),
        new IdList<TypeRow>(),
        new IdList<TypeRow>(),
        move(types),
        move(source),
    );
    template.calls = move(calls);
    result.rows.template = move(template);
    return move(result);
}

function checkedRead(stamps: mut<BodyStamps>): Body {
    let builder = new Builder(stamps.next());
    let block = new IdList<OperationRow>();
    const type = new Id<TypeRow>(1);
    const input = builder.input(type, ownedPassing, new SlotName("x", at(0)));
    const binding = builder.binding(input);
    const place = builder.place(input);
    const proof = builder.root;
    const scope = builder.scopeRef(proof);
    const root = builder.statement(at(0));
    const enter = builder.point(new Enter());
    const statement = builder.statement(at(1));
    const value = builder.expression(at(1), type);
    const read = builder.point(new Acquire());
    const result = builder.temporary(new Id<TypeRow>(2), proof);
    builder.append(block, at(1), new Copy(result, place), read);
    const check = builder.point(new Check());
    const checked = builder.temporary(type, proof);
    builder.append(block, at(1), new Copy(checked, place), check);
    builder.endExpression(value, new Read(binding, null));
    builder.endStatement(statement, new Evaluate<Child>(new Child(value, ownedPassing, check, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), enter, end));
    const code = builder.rows.block(block);
    return move(builder).finish(code, null);
}

function phasesMatch(input: Body, result: Body, shifted: boolean): boolean {
    const tree = result.structure();
    const count: uint32 = shifted ? 3 : 2;
    if (rowCount(tree.links) !== count || rowCount(rowAt(tree.expressions, 0).site.phases) !== count + 1) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const here = tree.link(new Id<OperationRow>(i)).point;
        const origin = result.sourcePhase(here);
        const step: uint32 = i === count - 1 ? 1 : 0;
        const expected = new Point(new ExpressionRef(input.rows.owner, 0), step);
        if (here.phase !== i || !samePoint(origin.point, expected) || origin.conversion !== (shifted && i === 1)) {
            return false;
        }
    }
    // Builder.endExpression adds the final observation even without a linked operation.
    const phases = rowAt(tree.expressions, 0);
    const last = result.sourcePhase(new Point(new ExpressionRef(tree.owner, 0), count));
    return (
        !last.conversion &&
        samePoint(last.point, new Point(new ExpressionRef(input.rows.owner, 0), 2)) &&
        is<Observe>(rowAt(phases.site.phases, count)) &&
        is<Acquire>(rowAt(phases.site.phases, 0)) &&
        (!shifted || is<Convert>(rowAt(phases.site.phases, 1))) &&
        is<Check>(rowAt(phases.site.phases, count - 1))
    );
}

export function convertedPhase(split: boolean): boolean {
    let stamps = new BodyStamps();
    const input = checkedRead(stamps);
    let kept = allOf(input);
    if (split) {
        kept.convert(new Id<OperationRow>(0));
    }
    const first = selectedPhases(input, kept, stamps);
    const all = allOf(first);
    const second = tidy(first, all, new Uses(first, all), stamps, null);
    return phasesMatch(input, first, split) && phasesMatch(input, second, split);
}

export function foldedPhase(yes: boolean): boolean {
    let stamps = new BodyStamps();
    const input = ternary(stamps, false, true);
    let kept = new Kept(2);
    kept.choose(new Id<OperationRow>(0), 0, yes);
    kept.keep(new Id<OperationRow>(1), 0);
    let ways = new Ways();
    ways.add(false, true, 0);
    ways.add(true, true, 0);
    let projected = new Ways();
    kept.project(ways, projected);
    const first = selectedPhases(input, kept, stamps);
    const all = allOf(first);
    const second = tidy(first, all, new Uses(first, all), stamps, null);
    const id = new Id<OperationRow>(0);
    const tree = second.structure();
    const here = tree.link(id).point;
    const chosen: uint32 = yes ? 2 : 3;
    const parent = second.sourcePhase(here);
    const own = second.sourcePhase(new Point(here.node, 0));
    return (
        projected.count() === 1 &&
        projected.fails(id) &&
        rowCount(tree.expressions) === 1 &&
        samePoint(here, new Point(new ExpressionRef(tree.owner, 0), 1)) &&
        !parent.conversion &&
        !own.conversion &&
        samePoint(parent.point, new Point(new ExpressionRef(input.rows.owner, 0), 0)) &&
        samePoint(own.point, new Point(new ExpressionRef(input.rows.owner, chosen), 0))
    );
}

export function invalidPhase(fault: uint32): void {
    let stamps = new BodyStamps();
    const input = checkedRead(stamps);
    const first = selectedPhases(input, allOf(input), stamps);
    if (fault === 0) {
        input.sourcePhase(input.structure().link(new Id<OperationRow>(0)).point);
    } else if (fault === 1) {
        first.sourcePhase(input.structure().link(new Id<OperationRow>(0)).point);
    } else {
        const local = new ExpressionRef(first.rows.owner, fault === 2 ? 1 : 0);
        first.sourcePhase(new Point(local, 3));
    }
}
