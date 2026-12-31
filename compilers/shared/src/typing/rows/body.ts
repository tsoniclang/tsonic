import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { BuiltIn } from "../../types/builtins/operations.js";
import type { Quotes } from "../../types/rows/type-rows.js";
import { Quotations } from "../../types/formation/quotations.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import {
    type Arrival,
    ArrayValue,
    ArrowValue,
    type CapturedPlace,
    DirectCall,
    type ExpressionId,
    Faulty,
    type Meaning,
    Required,
    Joining,
    type Lesson,
    ListValue,
    type RecordPart,
    type RecordSource,
    RecordValue,
    ResourceCall,
    TypedExpression,
    ValueCall,
    View,
} from "./expressions.js";
import { type SharedMember, SharedName, type SourceField } from "./field-rows.js";
import { Known } from "./known.js";
import { Locals } from "./locals.js";
import { Places } from "./paths.js";
import {
    type Action,
    type CaseArm,
    Combine,
    Sequence,
    Settling,
    Store,
    type StatementId,
    TypedStatement,
} from "./statements.js";
import type { Returned, Way } from "./returned.js";
import type { DirectInput, Requirement, Selected } from "./targets.js";

export class Boundary implements ImplicitlyCopyable {
    readonly locals: uint32;
    readonly declarations: uint32;
    readonly expressions: uint32;
    readonly statements: uint32;
    readonly switches: uint32;
    readonly arguments: uint32;
    readonly actions: uint32;
    readonly known: uint32;
    readonly arrows: uint32;
    readonly captures: uint32;
    readonly requirements: uint32;
    readonly parts: uint32;
    readonly fields: uint32;
    readonly members: uint32;
    readonly lessons: uint32;
    readonly ways: uint32;
    readonly directInputs: uint32;
    readonly positions: uint32;
    readonly quotations: uint32;

    constructor(rows: TypedRows, inputs: uint32, actions: uint32, captures: uint32) {
        this.locals = rows.locals.count();
        this.declarations = rows.locals.mark();
        this.expressions = rows.expressions.count();
        this.statements = rows.statements.count();
        this.switches = rows.switches.count();
        this.arguments = inputs;
        this.actions = actions;
        this.known = rows.known.mark();
        this.arrows = rowCount(rows.arrows);
        this.captures = captures;
        this.requirements = rowCount(rows.requirements);
        this.parts = rowCount(rows.parts);
        this.fields = rowCount(rows.fields);
        this.members = rowCount(rows.members);
        this.lessons = rowCount(rows.lessons);
        this.ways = rowCount(rows.ways);
        this.directInputs = rowCount(rows.directInputs);
        this.positions = rows.positions.count();
        this.quotations = rows.quotations.count();
    }
}

// Rows of the expressions or statements that a repeated round types again.
function discard(table: mut<PairIndex>, first: uint32): void {
    let kept = table.count();
    while (kept !== 0 && table.leftAt(kept - 1) >= first) {
        table.pop();
        kept -= 1;
    }
}

export class TypedRows {
    places: Places;
    locals: Locals;
    known: Known;
    installations: PairIndex;
    refused: PairIndex;
    // The roots of the expressions that are reached and can fail.
    private failing: PairIndex;
    // The places whose old value has a release that can fail when the statement writes.
    private replacing: PairIndex;
    // The statements that release something of their own that can fail, and those that leave such a thing in their scope.
    private leaking: PairIndex;
    private holding: PairIndex;
    // The places that a write, a move or a loan for change names.
    private written: PairIndex;
    // The function expressions whose call changes something that the function captured.
    private changing: PairIndex;
    // The arguments that the called function gets as a copy.
    private copied: PairIndex;
    // The one subscript whose range the author acknowledged, by expression ID.
    private accesses: PairIndex;
    arrows: List<TypedBody>;
    requirements: List<Requirement>;
    private captures: List<CapturedPlace>;
    // Whether the body, or an arrow in it, reads a value that was not known yet.
    awaiting: boolean;
    hasRequests: boolean;
    // A use of an already refused name need not add another finding.
    private firstFault: ExpressionId | null;
    expressions: Arena<TypedExpression>;
    statements: Arena<TypedStatement>;
    switches: Arena<List<CaseArm>>;
    private arguments: IdList<TypedExpression>;
    private actions: IdList<TypedStatement>;
    // Of all record literals.
    parts: List<RecordPart>;
    fields: List<SourceField>;
    // Of all shared fields.
    members: List<SharedMember>;
    // Of all tests for a shape.
    lessons: List<Lesson>;
    // The `return` statements that are reached, if they say what the result is.
    ways: List<Way>;
    directInputs: List<DirectInput>;
    // Of all lists that patterns take apart.
    positions: Uint32Vector;
    // The arrows of all `ast` parameters.
    quotations: Quotations;
    // The `return` statements that do not give the result, although their value is evaluated.
    private abandoned: PairIndex;

    constructor() {
        this.places = new Places();
        this.locals = new Locals();
        this.known = new Known();
        this.installations = new PairIndex();
        this.refused = new PairIndex();
        this.failing = new PairIndex();
        this.replacing = new PairIndex();
        this.leaking = new PairIndex();
        this.holding = new PairIndex();
        this.written = new PairIndex();
        this.changing = new PairIndex();
        this.copied = new PairIndex();
        this.accesses = new PairIndex();
        this.arrows = createList<TypedBody>();
        this.requirements = createList<Requirement>();
        this.captures = createList<CapturedPlace>();
        this.awaiting = false;
        this.hasRequests = false;
        this.firstFault = null;
        this.expressions = new Arena<TypedExpression>();
        this.statements = new Arena<TypedStatement>();
        this.switches = new Arena<List<CaseArm>>();
        this.arguments = new IdList<TypedExpression>();
        this.actions = new IdList<TypedStatement>();
        this.parts = createList<RecordPart>();
        this.fields = createList<SourceField>();
        this.members = createList<SharedMember>();
        this.lessons = createList<Lesson>();
        this.ways = createList<Way>();
        this.directInputs = createList<DirectInput>();
        this.positions = new Uint32Vector(0xffff_ffff);
        this.quotations = new Quotations();
        this.abandoned = new PairIndex();
    }

    boundary(): Boundary {
        return new Boundary(this, this.arguments.count(), this.actions.count(), rowCount(this.captures));
    }

    rewind(this: mut<TypedRows>, mark: Boundary): void {
        while (this.switches.count() > mark.switches) {
            this.switches.pop();
        }
        while (this.statements.count() > mark.statements) {
            this.statements.pop();
        }
        this.arguments.truncate(mark.arguments);
        this.actions.truncate(mark.actions);
        while (rowCount(this.parts) > mark.parts) {
            popRow(this.parts);
        }
        while (rowCount(this.fields) > mark.fields) {
            popRow(this.fields);
        }
        while (rowCount(this.members) > mark.members) {
            popRow(this.members);
        }
        while (rowCount(this.lessons) > mark.lessons) {
            popRow(this.lessons);
        }
        while (rowCount(this.ways) > mark.ways) {
            popRow(this.ways);
        }
        while (rowCount(this.directInputs) > mark.directInputs) {
            popRow(this.directInputs);
        }
        this.positions.truncate(mark.positions);
        this.quotations.truncate(mark.quotations);
        discard(this.abandoned, mark.statements);
        this.places.discardFrom(mark.expressions);
        discard(this.failing, mark.expressions);
        discard(this.replacing, mark.expressions);
        discard(this.leaking, mark.statements);
        discard(this.holding, mark.statements);
        discard(this.written, mark.expressions);
        discard(this.changing, mark.expressions);
        discard(this.copied, mark.expressions);
        discard(this.accesses, mark.expressions);
        while (rowCount(this.arrows) > mark.arrows) {
            popRow(this.arrows);
        }
        while (rowCount(this.captures) > mark.captures) {
            popRow(this.captures);
        }
        while (rowCount(this.requirements) > mark.requirements) {
            popRow(this.requirements);
        }
        this.known.rewind(mark.expressions, mark.known);
        if (this.firstFault !== null && this.firstFault.position >= mark.expressions) {
            this.firstFault = null;
        }
        while (this.expressions.count() > mark.expressions) {
            this.expressions.pop();
        }
        this.locals.discardFrom(mark.locals, mark.declarations);
    }

    faulty(): boolean {
        return this.firstFault !== null;
    }

    expression(this: mut<TypedRows>, node: NodeId, type: TypeId, meaning: owned<Meaning>): ExpressionId {
        if (is<Required>(meaning)) {
            this.hasRequests = true;
        }
        this.known.record(this.expressions, this.locals, meaning);
        const id = this.expressions.add(new TypedExpression(node, type, move(meaning)));
        const stored: borrow<TypedExpression> = this.expressions.at(id);
        if (is<Faulty>(stored.meaning) && this.firstFault === null) {
            this.firstFault = id;
        }
        this.places.record(id, stored.meaning);
        return id;
    }

    share(this: mut<TypedRows>, text: string, members: List<SharedMember>): SharedName {
        const first = rowCount(this.members);
        const count = rowCount(members);
        for (let position: uint32 = 0; position < count; position += 1) {
            appendRow(this.members, rowAt(members, position));
        }
        return new SharedName(text, first, count);
    }

    // The same name with the rows of another body.
    adopt(this: mut<TypedRows>, other: TypedRows, shared: SharedName): SharedName {
        let members = createList<SharedMember>();
        for (let position: uint32 = 0; position < shared.count; position += 1) {
            appendRow(members, rowAt(other.members, shared.first + position));
        }
        return this.share(shared.text, members);
    }

    // A statement can use the place under the last view.
    fail(this: mut<TypedRows>, id: ExpressionId): void {
        const meaning = this.expressions.at(id).meaning;
        if (is<View>(meaning)) {
            this.failing.insert(meaning.base.position, 0, 0);
        }
        this.failing.insert(id.position, 0, 0);
    }

    replace(this: mut<TypedRows>, id: ExpressionId): void {
        this.replacing.insert(id.position, 0, 0);
    }
    replaces(id: ExpressionId): boolean {
        return this.replacing.lookup(id.position, 0) !== null;
    }
    // Whether the statement ends an old value in this way.
    renews(id: StatementId): boolean {
        const action = this.statements.at(id).action;
        if (is<Store>(action)) {
            return this.replaces(action.target);
        }
        if (is<Settling>(action)) {
            return this.replaces(action.store.target);
        }
        return is<Combine>(action) && this.replaces(action.target);
    }

    leak(this: mut<TypedRows>, id: StatementId): void {
        this.leaking.insert(id.position, 0, 0);
    }
    leaks(id: StatementId): boolean {
        return this.leaking.lookup(id.position, 0) !== null;
    }
    hold(this: mut<TypedRows>, id: StatementId): void {
        this.holding.insert(id.position, 0, 0);
    }
    holds(id: StatementId): boolean {
        return this.holding.lookup(id.position, 0) !== null;
    }

    // Takes out the ways from `first` to `end`, because a finalizer never lets them through.
    replaceWays(this: mut<TypedRows>, first: uint32, end: uint32): void {
        let later = createList<Way>();
        while (rowCount(this.ways) > end) {
            appendRow(later, popRow(this.ways));
        }
        while (rowCount(this.ways) > first) {
            const way = popRow(this.ways);
            this.abandon(way.statement);
        }
        while (rowCount(later) !== 0) {
            appendRow(this.ways, popRow(later));
        }
    }

    abandon(this: mut<TypedRows>, id: StatementId): void {
        this.abandoned.insert(id.position, 0, 0);
    }
    abandons(id: StatementId): boolean {
        return this.abandoned.lookup(id.position, 0) !== null;
    }

    write(this: mut<TypedRows>, id: ExpressionId): void {
        this.written.insert(id.position, 0, 0);
    }
    writes(id: ExpressionId): boolean {
        return this.written.lookup(id.position, 0) !== null;
    }
    change(this: mut<TypedRows>, id: ExpressionId): void {
        this.changing.insert(id.position, 0, 0);
    }
    changes(id: ExpressionId): boolean {
        return this.changing.lookup(id.position, 0) !== null;
    }

    acknowledge(this: mut<TypedRows>, id: ExpressionId): void {
        const meaning = this.expressions.at(id).meaning;
        const element = is<View>(meaning) ? meaning.base : id;
        this.accesses.insert(element.position, 0, 0);
    }

    acknowledged(id: ExpressionId): boolean {
        return this.accesses.lookup(id.position, 0) !== null;
    }

    copy(this: mut<TypedRows>, id: ExpressionId): void {
        this.copied.insert(id.position, 0, 0);
    }
    copies(id: ExpressionId): boolean {
        return this.copied.lookup(id.position, 0) !== null;
    }

    expressionAt(position: uint32): ExpressionId {
        return new Id<TypedExpression>(position);
    }

    arrow(
        this: mut<TypedRows>,
        body: owned<TypedBody>,
        places: List<CapturedPlace>,
        node: NodeId,
        moving: boolean,
    ): ArrowValue {
        const position = rowCount(this.arrows);
        const first = rowCount(this.captures);
        if (body.rows.awaiting) {
            this.awaiting = true;
        }
        appendRow(this.arrows, move(body));
        for (let i: uint32 = 0; i < rowCount(places); i += 1) {
            const place = rowAt(places, i);
            appendRow(this.captures, place);
        }
        return new ArrowValue(node, position, first, rowCount(places), moving);
    }

    captured(arrow: ArrowValue, position: uint32): borrow<CapturedPlace, this> {
        return rowAt(this.captures, arrow.first + position);
    }

    valueCall(
        this: mut<TypedRows>,
        callee: ExpressionId,
        inputs: IdList<TypedExpression>,
        mode: PassingMode,
    ): ValueCall {
        const first = this.arguments.count();
        this.append(inputs);
        return new ValueCall(callee, first, inputs.count(), mode, this.known.body(this.expressions, callee));
    }

    fails(id: ExpressionId): boolean {
        return this.failing.lookup(id.position, 0) !== null;
    }

    statement(this: mut<TypedRows>, node: NodeId, action: owned<Action>): StatementId {
        return this.statements.add(new TypedStatement(node, move(action)));
    }

    call(
        this: mut<TypedRows>,
        target: Selected,
        receiver: ExpressionId | null,
        inputs: IdList<TypedExpression>,
        quotes: Quotes | null,
        acknowledged: boolean,
    ): DirectCall {
        const first = this.arguments.count();
        if (receiver !== null) {
            this.arguments.append(receiver);
        }
        this.append(inputs);
        return new DirectCall(target, first, this.arguments.count() - first, quotes, acknowledged);
    }

    private append(this: mut<TypedRows>, inputs: IdList<TypedExpression>): void {
        for (let i: uint32 = 0; i < inputs.count(); i += 1) {
            this.arguments.append(inputs.at(i));
        }
    }

    // `given` is about the last input, if that is a value that the operation takes.
    resource(
        this: mut<TypedRows>,
        operation: BuiltIn,
        type: TypeId,
        inputs: IdList<TypedExpression>,
        given: Arrival | null,
    ): ResourceCall {
        const first = this.arguments.count();
        this.append(inputs);
        return new ResourceCall(operation, type, first, inputs.count(), given);
    }

    record(this: mut<TypedRows>, given: List<RecordPart>): RecordValue {
        const first = rowCount(this.parts);
        for (let position: uint32 = 0; position < rowCount(given); position += 1) {
            appendRow(this.parts, rowAt(given, position));
        }
        return new RecordValue(first, rowCount(given));
    }

    // The position of the first row.
    sourceFields(this: mut<TypedRows>, given: List<SourceField>): uint32 {
        const first = rowCount(this.fields);
        for (let position: uint32 = 0; position < rowCount(given); position += 1) {
            appendRow(this.fields, rowAt(given, position));
        }
        return first;
    }

    sourceField(source: RecordSource, position: uint32): borrow<SourceField, this> {
        return rowAt(this.fields, source.first + position);
    }

    part(record: RecordValue, position: uint32): borrow<RecordPart, this> {
        return rowAt(this.parts, record.first + position);
    }

    joining(this: mut<TypedRows>, parts: IdList<TypedExpression>): Joining {
        const first = this.arguments.count();
        this.append(parts);
        return new Joining(first, parts.count());
    }

    array(this: mut<TypedRows>, element: TypeId, inputs: IdList<TypedExpression>, fill: boolean): ArrayValue {
        const first = this.arguments.count();
        this.append(inputs);
        return new ArrayValue(element, first, inputs.count(), fill);
    }

    list(this: mut<TypedRows>, element: TypeId, parts: IdList<TypedExpression>): ListValue {
        const first = this.arguments.count();
        this.append(parts);
        return new ListValue(element, first, parts.count());
    }

    argument(first: uint32, position: uint32): ExpressionId {
        return this.arguments.at(first + position);
    }

    sequence(this: mut<TypedRows>, children: IdList<TypedStatement>): Sequence {
        const first = this.actions.count();
        for (let i: uint32 = 0; i < children.count(); i += 1) {
            this.actions.append(children.at(i));
        }
        return new Sequence(first, children.count(), false);
    }

    // The statements of a pattern.
    pattern(this: mut<TypedRows>, children: IdList<TypedStatement>): Sequence {
        const group = this.sequence(children);
        return new Sequence(group.first, group.count, true);
    }

    child(sequence: Sequence, position: uint32): StatementId {
        return this.actions.at(sequence.first + position);
    }
}

export class BodyResult implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: PassingMode;
    readonly constructing: boolean;

    constructor(type: TypeId, access: PassingMode, constructing: boolean) {
        this.type = type;
        this.access = access;
        this.constructing = constructing;
    }
}

// How a body ends, and the declaration of a generator.
export class BodyEnd implements ImplicitlyCopyable {
    readonly reached: boolean;
    readonly suspension: FunctionModifier | null;
    readonly generator: NodeId | null;

    constructor(reached: boolean, suspension: FunctionModifier | null, generator: NodeId | null) {
        this.reached = reached;
        this.suspension = suspension;
        this.generator = generator;
    }
}

export class TypedBody {
    readonly rows: TypedRows;
    readonly root: StatementId;
    readonly result: BodyResult;
    // How the body gives its type. Null if the source has the result.
    readonly returned: Returned | null;
    readonly fallsThrough: boolean;
    // `async` and `*` before the function or the arrow.
    readonly suspension: FunctionModifier | null;
    // The declaration of a generator, whose body waits before its first statement.
    readonly generator: NodeId | null;

    constructor(
        rows: owned<TypedRows>,
        root: StatementId,
        result: BodyResult,
        returned: owned<Returned | null>,
        end: BodyEnd,
    ) {
        this.returned = move(returned);
        this.suspension = end.suspension;
        this.generator = end.generator;
        this.rows = move(rows);
        this.root = root;
        this.result = result;
        this.fallsThrough = end.reached;
    }
}
