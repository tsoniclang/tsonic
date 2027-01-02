import { cloneBody, type Components } from "../../src/lowering/places/clones.js";
import { kindString, kindInt32 } from "../../src/types/domains/domains.js";
import type { InstanceId, InstanceKey } from "../../src/core/storage/key.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { type Body, BodyRows, type Branch as TemplateBranch } from "../../src/core/bodies/body.js";
import { LocalDeclaration, Builder } from "../../src/core/bodies/builder.js";
import { Call as InvokeProof, type Target } from "../../src/core/operations/call.js";
import {
    Call,
    Construct,
    Fill,
    type ExpressionKind,
    FunctionValue,
    Initializer,
    Literal,
    Read,
} from "../../src/core/bodies/expressions.js";
import { Child, type OpenScalar, OpenQuotation, type Pause } from "../../src/core/bodies/links.js";
import {
    type StatementKind,
    Branch,
    Declare,
    Evaluate,
    Sequence,
    Store,
    StorePoints,
} from "../../src/core/bodies/statements.js";
import {
    Activate,
    SelectPlace,
    BindingRef,
    BodyStamps,
    type Occurrence,
    type Phase,
    Complete,
    Convert,
    Enter,
    ExpressionRef,
    Install,
    Observe,
    Point,
    ProofOnly,
    StatementRef,
    Test,
} from "../../src/core/bodies/structure.js";
import { Ways } from "../../src/core/bodies/ways.js";
import { Widen } from "../../src/core/operations/build.js";
import { Choose, Scope } from "../../src/core/operations/control.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import type { Constant } from "../../src/core/storage/constant.js";
import { Copy, Write } from "../../src/core/operations/transfer.js";
import { Block } from "../../src/core/storage/block.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { SlotName } from "../../src/core/storage/slot.js";
import { allOf, Kept } from "../../src/instances/retention/kept.js";
import { Occurrences, Specialization } from "../../src/instances/occurrences.js";
import { Code } from "../../src/instances/part.js";
import { Relocation } from "../../src/instances/relocate.js";
import { Renumbering } from "../../src/instances/retention/renumber.js";
import { SharedFields, type Shapes } from "../../src/instances/shared-fields.js";
import { substitute } from "../../src/instances/substitute.js";
import { tidy } from "../../src/instances/tidy.js";
import { Uses } from "../../src/instances/retention/uses.js";
import { type borrow, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { type Quotation, QuoteSlot } from "../../src/types/formation/quotations.js";
import { Types } from "../../src/types/formation/formation.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../src/types/rows/type-rows.js";

function at(index: uint32): Origin {
    return new Origin(new Id<Node>(index), roleWritten);
}

function empty(builder: mut<Builder>, index: uint32): StatementRef {
    const proof = builder.root;
    const scope = builder.scopeRef(proof);
    const id = builder.statement(at(index));
    const enter = builder.point(new Enter());
    const done = builder.point(new Complete());
    builder.endStatement(id, new Sequence(scope, createList<StatementRef>(), enter, done));
    return id;
}

function branches(stamps: mut<BodyStamps>, effect: boolean, scoped: boolean): Body {
    let builder = new Builder(stamps.next());
    let block = new IdList<OperationRow>();
    const type = new Id<TypeRow>(1);
    const input = builder.input(type, ownedPassing, new SlotName("flag", at(0)));
    const place = builder.place(input);
    const binding = builder.binding(input);
    const proof = builder.root;
    const scope = builder.scopeRef(proof);
    const root = builder.statement(at(0));
    const enter = builder.point(new Enter());
    const branch = builder.statement(at(1));
    const test = builder.expression(at(1), type);
    const take = builder.point(new Observe());
    if (effect) {
        const temp = builder.temporary(type, proof);
        builder.append(block, at(1), new Copy(temp, place), take);
    }
    const decision = builder.decision();
    builder.endExpression(test, new Read(binding, null));
    const yes = empty(builder, 2);
    const no = scoped ? null : empty(builder, 3);
    const none = new Block(0, 0);
    if (scoped) {
        const mark = builder.scope(proof);
        const boundary = builder.point(new ProofOnly());
        builder.append(block, at(1), new Scope(mark, none), boundary);
    }
    builder.append(block, at(1), new Choose(place, none, none), decision);
    builder.endStatement(branch, new Branch<Child>(new Child(test, ownedPassing, take, decision, null), yes, no));
    let children = createList<StatementRef>();
    appendRow(children, branch);
    const done = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), enter, done));
    const body = builder.rows.block(block);
    return move(builder).finish(body, null);
}

class NoFields implements Shapes {
    field(type: TypeId, name: string, content: TypeId): uint32 | null {
        return null;
    }
    fits(type: TypeId, shape: TypeId): boolean {
        return false;
    }
}

function serial(node: Occurrence): uint32 {
    return is<StatementRef>(node) ? node.owner.serial : node.owner.serial;
}

function position(node: Occurrence): uint32 {
    return is<StatementRef>(node) ? node.position : node.position;
}

function projected(body: Body): boolean {
    const tree = body.structure();
    const owner = tree.owner.serial;
    const branch: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    const read = rowAt(tree.expressions, 0);
    const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = read.kind;
    const link = tree.link(new Id<OperationRow>(0));
    if (!is<Branch<Child>>(branch) || !is<Read>(op)) {
        return false;
    }
    const decision = branch.test.decision;
    const local = op.root;
    if (decision === null || !is<BindingRef>(local)) {
        return false;
    }
    const spelling = body.rows.slots.at(rowAt(tree.bindings, local.position).slot).name;
    const name = spelling === null ? null : spelling.text;
    return (
        local.owner.serial === owner &&
        name !== null &&
        name === "flag" &&
        rowAt(tree.scopes, 0).scope.owner.serial === owner &&
        tree.root.owner.serial === owner &&
        branch.yes.owner.serial === owner &&
        read.type.position === 3 &&
        serial(branch.test.take.node) === owner &&
        branch.test.expression.owner.serial === owner &&
        serial(decision.node) === owner &&
        serial(link.point.node) === owner &&
        is<ExpressionRef>(link.point.node) &&
        position(link.point.node) === position(decision.node) &&
        link.point.phase === decision.phase &&
        link.position === 0 &&
        is<Test>(rowAt(read.site.phases, decision.phase))
    );
}

export function repeated(): boolean {
    let stamps = new BodyStamps();
    let ways = new Ways();
    ways.add(false, true, 0);
    const code = new Code(branches(stamps, false, false), move(ways), createList<TemplateBranch>(), null);
    const types = new Types();
    const shapes = new NoFields();
    const fields = new SharedFields(types, shapes);
    let map = new Relocation();
    map.types.insert(1, 0, 3);
    let first = new Ways();
    let second = new Ways();
    const a = substitute(new Specialization(fields, map), code, null, first, stamps);
    const b = substitute(new Specialization(fields, map), code, null, second, stamps);
    const before = code.body.structure().owner.serial;
    return (
        a.structure().owner.serial > before &&
        b.structure().owner.serial > a.structure().owner.serial &&
        first.count() === 1 &&
        second.count() === 1 &&
        projected(a) &&
        projected(b)
    );
}

export function foldedBoundary(): boolean {
    let stamps = new BodyStamps();
    const body = branches(stamps, false, true);
    let kept = new Kept(body.rows.operations.count());
    const boundary = new Id<OperationRow>(0);
    kept.keep(boundary, 0);
    kept.open(boundary, 1);
    kept.choose(new Id<OperationRow>(1), 0, false);
    const uses = new Uses(body, kept);
    const result = tidy(body, kept, uses, stamps, null);
    const tree = result.structure();
    const owner = tree.link(boundary).point.node;
    return (
        rowCount(tree.statements) === 2 &&
        is<StatementRef>(owner) &&
        owner.position === 1 &&
        is<Evaluate<Child>>(rowAt(tree.statements, owner.position).kind)
    );
}

export function fold(yes: boolean, effect: boolean): boolean {
    let stamps = new BodyStamps();
    const body = branches(stamps, effect, false);
    let kept = new Kept(body.rows.operations.count());
    if (effect) {
        kept.keep(new Id<OperationRow>(0), 0);
    }
    kept.choose(new Id<OperationRow>(effect ? 1 : 0), 0, yes);
    const uses = new Uses(body, kept);
    const result = tidy(body, kept, uses, stamps, null);
    const tree = result.structure();
    const root: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 0).kind;
    const count: uint32 = effect ? 2 : 1;
    if (!is<Sequence>(root) || rowCount(root.children) !== count) {
        return false;
    }
    const selected = rowAt(root.children, count - 1);
    const arm = rowAt(tree.statements, selected.position);
    const expected: uint32 = yes ? 2 : 3;
    if (arm.site.origin.node.position !== expected || !is<Sequence>(arm.kind)) {
        return false;
    }
    if (!effect) {
        return rowCount(tree.expressions) === 0 && rowCount(tree.links) === 0 && rowCount(tree.statements) === 2;
    }
    const evaluation: borrow<StatementKind<Child, Pause, Point>> = rowAt(
        tree.statements,
        rowAt(root.children, 0).position,
    ).kind;
    return (
        is<Evaluate<Child>>(evaluation) &&
        evaluation.value.decision === null &&
        rowCount(tree.links) === 1 &&
        rowCount(tree.expressions) === 1 &&
        serial(tree.link(new Id<OperationRow>(0)).point.node) === tree.owner.serial
    );
}

// Always discard the first declaration so each survivor is renumbered.
// Exercise both the typed use marks and the independent proof slot marks.
export function declared(mode: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    let block = new IdList<OperationRow>();
    const type = new Id<TypeRow>(1);
    const proof = builder.root;
    const scope = builder.scopeRef(proof);
    const root = builder.statement(at(0));
    const enter = builder.point(new Enter());
    let children = createList<StatementRef>();
    const idle = builder.statement(at(1));
    const unused = builder.local(
        type,
        ownedPassing,
        new LocalDeclaration(new SlotName("unused", at(1)), proof, true, idle),
    );
    const emptyBinding = builder.binding(unused);
    const emptyEnd = builder.point(new Complete());
    builder.endStatement(idle, new Declare<Child>(emptyBinding, null, emptyEnd));
    appendRow(children, idle);
    const statement = builder.statement(at(2));
    const slot = builder.local(
        type,
        ownedPassing,
        new LocalDeclaration(new SlotName("kept", at(2)), proof, true, statement),
    );
    const local = builder.binding(slot);
    const constant = new Id<Constant>(0);
    if (mode === 1 || mode === 5) {
        const value = builder.expression(at(2), type);
        builder.point(new Observe());
        builder.endExpression(value, new Literal(constant, null));
        const install = builder.point(new Install());
        if (mode === 1) {
            const place = builder.place(slot);
            builder.append(block, at(2), new Write(place, constant, null), install);
        }
        const input = new Child(value, ownedPassing, install, null, null);
        builder.endStatement(statement, new Declare<Child>(local, input, install));
    } else {
        const end = builder.point(new Complete());
        builder.endStatement(statement, new Declare<Child>(local, null, end));
    }
    appendRow(children, statement);
    if (mode === 2 || mode === 3) {
        const use = builder.statement(at(3));
        const expression = builder.expression(at(3), type);
        if (mode === 2) {
            builder.point(new Observe());
            builder.endExpression(expression, new Read(local, null));
        } else {
            const capture = builder.expression(at(3), type);
            builder.point(new Observe());
            builder.endExpression(capture, new Read(local, null));
            let captures = createList<Child>();
            const taken = builder.point(new Install());
            appendRow(captures, new Child(capture, ownedPassing, taken, null, null));
            builder.endExpression(expression, new FunctionValue<Child>(new Id<InstanceKey>(0), move(captures), taken));
        }
        const end = builder.point(new Complete());
        builder.endStatement(use, new Evaluate<Child>(new Child(expression, ownedPassing, end, null, null)));
        appendRow(children, use);
    } else if (mode === 4) {
        const later = builder.statement(at(4));
        const place = builder.place(slot);
        const left = builder.expression(at(4), type);
        builder.point(new SelectPlace());
        builder.endExpression(left, new Read(local, null));
        builder.destination(place);
        const select = builder.point(new SelectPlace());
        const value = builder.expression(at(4), type);
        builder.point(new Observe());
        builder.endExpression(value, new Literal(constant, null));
        const replace = builder.point(new Activate());
        const install = builder.point(new Install());
        builder.append(block, at(4), new Write(place, constant, null), install);
        const target = new Child(left, ownedPassing, select, null, null);
        const input = new Child(value, ownedPassing, replace, null, null);
        builder.endStatement(later, new Store<Child>(target, input, new StorePoints(replace, install), null, null));
        appendRow(children, later);
    }
    const done = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), enter, done));
    const ops = builder.rows.block(block);
    const body = move(builder).finish(ops, null);
    const kept = allOf(body);
    const uses = new Uses(body, kept);
    const result = tidy(body, kept, uses, stamps, null);
    return declarationSurvives(result, mode);
}

function declarationSurvives(result: Body, mode: uint32): boolean {
    const tree = result.structure();
    const sequence: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 0).kind;
    if (!is<Sequence>(sequence)) {
        return false;
    }
    if (mode === 0) {
        return (
            rowCount(tree.statements) === 1 &&
            rowCount(sequence.children) === 0 &&
            rowCount(tree.bindings) === 0 &&
            result.slotCount() === 0
        );
    }
    const first = rowAt(sequence.children, 0);
    const declaration: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, first.position).kind;
    if (mode === 5) {
        return (
            is<Evaluate<Child>>(declaration) &&
            declaration.value.expression.owner.serial === tree.owner.serial &&
            rowCount(tree.expressions) === 1 &&
            rowCount(tree.bindings) === 0 &&
            result.slotCount() === 0
        );
    }
    const survivor = rowAt(tree.bindings, 0);
    const origin = survivor.declaration;
    const spelling = result.rows.slots.at(survivor.slot).name;
    const name = spelling === null ? null : spelling.text;
    const expected: uint32 = mode === 1 || mode === 4 ? 1 : 0;
    if (origin === null || name === null || !is<Declare<Child>>(declaration)) {
        return false;
    }
    return (
        result.slotCount() === 1 &&
        rowCount(tree.bindings) === 1 &&
        name === "kept" &&
        origin.owner.serial === tree.owner.serial &&
        origin.position === first.position &&
        declaration.binding.position === 0 &&
        (declaration.initial !== null) === (mode === 1) &&
        result.operationCount() === expected
    );
}

function copies(stamps: mut<BodyStamps>): Body {
    let builder = new Builder(stamps.next());
    let block = new IdList<OperationRow>();
    const type = new Id<TypeRow>(1);
    const input = builder.input(type, ownedPassing, new SlotName("x", at(0)));
    const place = builder.place(input);
    const proof = builder.root;
    const scope = builder.scopeRef(proof);
    const root = builder.statement(at(0));
    const enter = builder.point(new Enter());
    const statement = builder.statement(at(1));
    const expression = builder.expression(at(1), type);
    const take = builder.point(new Observe());
    for (let i: uint32 = 0; i < 3; i += 1) {
        const result = builder.temporary(new Id<TypeRow>(2), proof);
        builder.append(block, at(i), new Copy(result, place), take);
    }
    const binding = builder.binding(input);
    builder.endExpression(expression, new Read(binding, null));
    builder.endStatement(statement, new Evaluate<Child>(new Child(expression, ownedPassing, take, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const done = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), enter, done));
    const body = builder.rows.block(block);
    return move(builder).finish(body, null);
}

export function compact(split: boolean): boolean {
    let stamps = new BodyStamps();
    const body = copies(stamps);
    let kept = allOf(body);
    kept.drop(new Id<OperationRow>(1));
    if (split) {
        kept.convert(new Id<OperationRow>(2));
    }
    const uses = new Uses(body, kept);
    const result = tidy(body, kept, uses, stamps, null);
    const tree = result.structure();
    const take: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    const first = tree.link(new Id<OperationRow>(0));
    const last = tree.link(new Id<OperationRow>(1));
    if (!is<Evaluate<Child>>(take) || first.position !== 0 || last.position !== 1 || last.point.phase !== 0) {
        return false;
    }
    if (!split) {
        return take.value.take.phase === 0 && rowCount(tree.links) === 2 && rowCount(tree.bindings) === 3;
    }
    const id = new Id<OperationRow>(2);
    const added = tree.link(id);
    const phases: borrow<List<Phase>> = rowAt(tree.expressions, 0).site.phases;
    return (
        rowCount(phases) === 2 &&
        is<Observe>(rowAt(phases, 0)) &&
        is<Convert>(rowAt(phases, 1)) &&
        take.value.take.phase === 1 &&
        added.position === 0 &&
        added.point.phase === 1 &&
        rowCount(tree.links) === 3 &&
        rowCount(tree.bindings) === 4 &&
        result.rows.slots.at(rowAt(tree.bindings, 3).slot).name === null &&
        is<Widen>(result.rows.operations.at(id).operation)
    );
}

export function retry(): boolean {
    let kept = new Kept(3);
    const first = kept.open(new Id<OperationRow>(0), 2);
    const decision = new Id<OperationRow>(1);
    const handler = new Id<OperationRow>(2);
    kept.choose(decision, first, true);
    kept.keep(handler, first + 1);
    kept.silence(handler);
    kept.rewind(first);
    return kept.chosen(decision) === null && !kept.visited(decision) && !kept.has(handler) && kept.handles(handler);
}

export function invalid(fault: uint32): void {
    let stamps = new BodyStamps();
    const body = branches(stamps, false, false);
    const kept = allOf(body);
    const uses = new Uses(body, kept);
    const change = new Renumbering(body.rows, uses, kept);
    const rows = new BodyRows(fault === 0 ? body.structure().owner : stamps.next());
    const ids = new Occurrences(body, rows, change);
    if (fault === 1) {
        ids.expression(new ExpressionRef(stamps.next(), 0));
    } else if (fault === 2) {
        ids.point(new Point(body.structure().root, 9));
    } else {
        ids.link(new Id<OperationRow>(0), 1);
    }
}

class CloneLayout implements Components {
    count(): uint32 {
        return 3;
    }
    type(position: uint32): TypeId {
        return new Id<TypeRow>(position + 2);
    }
    lent(position: uint32): boolean {
        return position === 2;
    }
    target(position: uint32): InstanceId | null {
        return position === 1 ? new Id<InstanceKey>(0) : null;
    }
}

function copied(body: Body, target: uint32): boolean {
    const tree = body.structure();
    const value = rowAt(tree.expressions, 0);
    if (!is<Construct<Child>>(value.kind) || rowCount(value.kind.parts) !== 3) {
        return false;
    }
    const second = rowAt(value.kind.parts, 1);
    if (!is<Initializer<Child>>(second) || second.position !== 1) {
        return false;
    }
    const row = rowAt(tree.expressions, second.value.expression.position);
    if (!is<Call<Child, Target>>(row.kind)) {
        return false;
    }
    const callee = row.kind.target;
    if (!is<Id<InstanceKey>>(callee) || callee.position !== target) {
        return false;
    }
    for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = body.rows.operations.at(id).operation;
        if (is<InvokeProof>(op)) {
            const link = tree.link(id);
            const node = link.point.node;
            const proof = op.target;
            return (
                is<Id<InstanceKey>>(proof) &&
                proof.position === target &&
                is<ExpressionRef>(node) &&
                node.owner.serial === tree.owner.serial &&
                node.position === second.value.expression.position &&
                link.point.phase === row.kind.invoke.phase &&
                link.position === 0
            );
        }
    }
    return false;
}

export function generated(): boolean {
    let stamps = new BodyStamps();
    const generated = cloneBody(stamps, at(0), new Id<TypeRow>(1), new CloneLayout(), null);
    let ways = new Ways();
    let reached = true;
    let failed: uint32 = 0;
    for (let i: uint32 = 0; i < generated.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (!reached) {
            ways.skip();
        } else if (is<InvokeProof>(generated.rows.operations.at(id).operation)) {
            ways.add(true, false, 0);
            reached = false;
            failed = i;
        } else {
            ways.add(false, true, 0);
        }
    }
    const code = new Code(move(generated), move(ways), createList<TemplateBranch>(), null);
    let types = new Types();
    const record = types.primitive(kindString);
    const field = types.primitive(kindInt32);
    const shapes = new NoFields();
    const fields = new SharedFields(types, shapes);
    let map = new Relocation();
    map.types.insert(1, 0, record.position);
    for (let i: uint32 = 2; i <= 4; i += 1) {
        map.types.insert(i, 0, field.position);
    }
    map.targets.insert(0, 0, 11);
    let selected = new Ways();
    const applied = substitute(new Specialization(fields, map), code, null, selected, stamps);
    const kept = allOf(applied);
    const uses = new Uses(applied, kept);
    const closed = tidy(applied, kept, uses, stamps, null);
    const id = new Id<OperationRow>(failed);
    return (
        !reached &&
        selected.fails(id) &&
        !selected.completes(id) &&
        !selected.reached(new Id<OperationRow>(failed + 1)) &&
        applied.structure().owner.serial !== closed.structure().owner.serial &&
        copied(code.body, 0) &&
        copied(applied, 11) &&
        copied(closed, 11)
    );
}

export function forms(): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const scope = builder.scopeRef(builder.root);
    const root = builder.statement(at(0));
    const enter = builder.point(new Enter());
    let children = createList<StatementRef>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const statement = builder.statement(at(i));
        const value = builder.expression(at(i), new Id<TypeRow>(1));
        const take = builder.point(new Observe());
        if (i === 0) {
            builder.endExpression(value, new OpenQuotation(new QuoteSlot(2)));
        } else {
            builder.endExpression(value, new Fill());
        }
        builder.endStatement(statement, new Evaluate<Child>(new Child(value, ownedPassing, take, null, null)));
        appendRow(children, statement);
    }
    const done = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), enter, done));
    const code = new Code(move(builder).finish(new Block(0, 0), null), new Ways(), createList<TemplateBranch>(), null);
    let map = new Relocation();
    map.types.insert(1, 0, 3);
    map.quotes.append(new Id<Quotation>(7));
    map.quotes.append(new Id<Quotation>(12));
    map.quotes.append(new Id<Quotation>(9));
    const types = new Types();
    const shapes = new NoFields();
    const fields = new SharedFields(types, shapes);
    let ways = new Ways();
    const applied = substitute(new Specialization(fields, map), code, null, ways, stamps);
    const kept = allOf(applied);
    const uses = new Uses(applied, kept);
    const closed = tidy(applied, kept, uses, stamps, null);
    const tree = closed.structure();
    const first: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
        tree.expressions,
        0,
    ).kind;
    const second: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
        tree.expressions,
        1,
    ).kind;
    return (
        rowCount(tree.expressions) === 2 &&
        rowCount(tree.links) === 0 &&
        is<OpenQuotation>(first) &&
        is<Id<Quotation>>(first.quotation) &&
        first.quotation.position === 9 &&
        is<Fill>(second) &&
        rowAt(tree.expressions, 1).type.position === 3
    );
}
