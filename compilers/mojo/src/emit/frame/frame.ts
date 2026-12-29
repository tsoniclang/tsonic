import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ActionId } from "@core/bodies/release";
import type { ConstantId } from "@core/storage/constant";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { LoopId } from "@core/storage/marks";
import type { SlotId } from "@core/storage/slot";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { runtimeLend, runtimeLendmut } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Choice, type Expression, ListLiteral, Load, Member, Reference } from "../../tree/expression.js";
import { FloatLiteral, IntegerLiteral, TextLiteral, TruthLiteral } from "../../tree/literal.js";
import { Assign, Evaluate, If, Protect, type Statement, Variable } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { runtimeCall } from "../adapters/apply.js";
import { type ExpressionId, load, member, method0, reference, take, temporaryName } from "./expression.js";
import { FrameFields } from "../slots/field.js";
import type { Link } from "./link.js";

// How many expressions can be inside each other. A deeper one gets a name.
const highest: uint32 = 100;

// What a slot holds.
class Held implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Held): boolean {
        return this.label === other.label;
    }
}

export type { Held };

// The value itself, or a loan that says everything.
export const heldValue = new Held("value");
// A pointer for reading, or for change.
export const heldRead = new Held("read");
export const heldChange = new Held("change");

// An expression that no statement has used yet. A loan that is a pointer is open as the place behind it, such as `p[]`.
export class Open implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    // The type of a variable for it.
    readonly type: Id<Type>;
    readonly held: Held;
    // It means the same at its use as here: a constant, or a place that nothing changes until then.
    readonly late: boolean;
    // A variable with it is empty after its use.
    readonly moves: boolean;

    constructor(value: ExpressionId, type: Id<Type>, held: Held, late: boolean, moves: boolean) {
        this.value = value;
        this.type = type;
        this.held = held;
        this.late = late;
        this.moves = moves;
    }
}

// What an operation gives.
export class Result implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly late: boolean;

    constructor(value: ExpressionId, late: boolean) {
        this.value = value;
        this.late = late;
    }
}

export function literal(tree: Tree, value: ExpressionId): boolean {
    const row = tree.expressions.at(value);
    return is<IntegerLiteral>(row) || is<FloatLiteral>(row) || is<TextLiteral>(row) || is<TruthLiteral>(row);
}

// Whether Mojo has to be told the type before it converts the expression to an `Optional`.
export function bare(link: Link, value: ExpressionId): boolean {
    const row = link.tree.expressions.at(value);
    return literal(link.tree, value) || is<ListLiteral>(row) || staticText(link, row);
}

// A constant text, or a choice of two texts that the program writes. Its type is `StaticString`.
function staticText(link: Link, row: Expression): boolean {
    if (is<Reference>(row)) {
        return link.text(row.binding);
    }
    if (!is<Choice>(row)) {
        return false;
    }
    const other = link.tree.expressions.at(row.no);
    return is<TextLiteral>(other) || staticText(link, other);
}

// How a slot or a field holds something of this type.
export function heldAs(link: Link, type: TypeId, content: PassingMode): Held {
    if (
        content.owned() ||
        link.gpu.registerRead(type, content) ||
        loanForm(link.program, type, content.mutable()).whole
    ) {
        return heldValue;
    }
    return content.mutable() ? heldChange : heldRead;
}

// A reference parameter can be promoted to independent values for two aliases. Pass the cell address.
export function inputHeld(link: Link, type: TypeId, content: PassingMode): Held {
    return content.read() && link.layout.loans.cell(type) ? heldAs(link, type, content) : heldValue;
}

// The place behind a name with a pointer, or the name.
export function behind(tree: mut<Tree>, name: ExpressionId, held: Held): ExpressionId {
    return held.same(heldValue) ? name : load(tree, name, held.same(heldChange));
}

// What a variable holds for an open expression: `lend(place)`, or the pointer if the place is one behind a pointer.
export function holding(link: mut<Link>, value: ExpressionId, held: Held): ExpressionId {
    if (held.same(heldValue)) {
        return value;
    }
    const change = held.same(heldChange);
    const row = link.tree.expressions.at(value);
    if (is<Load>(row) && row.change !== null && row.change === change) {
        return row.pointer;
    }
    return runtimeCall(link, change ? runtimeLendmut : runtimeLend, value);
}

// An action tail can be shared by normal and failing routes.
export class Stop implements ImplicitlyCopyable {
    readonly action: ActionId;
    failing: boolean;

    constructor(action: ActionId, failing: boolean) {
        this.action = action;
        this.failing = failing;
    }
}

// Compiler state for a nested visitor. An exit from the body can leave
// several enclosing visitors, one checked RunEnd at a time.
export class Delivery implements ImplicitlyCopyable {
    readonly loop: LoopId;
    readonly owner: SlotId;
    readonly item: ExpressionId;
    readonly route: ExpressionId;
    readonly leaving: ExpressionId;
    returns: boolean;
    closes: boolean;
    result: SlotId | null;

    constructor(loop: LoopId, owner: SlotId, item: ExpressionId, route: ExpressionId, leaving: ExpressionId) {
        this.loop = loop;
        this.owner = owner;
        this.item = item;
        this.route = route;
        this.leaving = leaving;
        this.returns = false;
        this.closes = false;
        this.result = null;
    }
}

// The statements of one body while it is written, and its open expressions.
class RoundItem implements ImplicitlyCopyable {
    readonly at: SlotId;
    readonly value: ExpressionId;

    constructor(at: SlotId, value: ExpressionId) {
        this.at = at;
        this.value = value;
    }
}

// A private handler protects execution without opening a source scope.
class ProtectedRegion implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly body: uint32;
    readonly declarations: uint32;

    constructor(depth: uint32, body: uint32, declarations: uint32) {
        this.depth = depth;
        this.body = body;
        this.declarations = declarations;
    }
}

export class Frame {
    link: mut<Link>;
    // The loop of the thread, or null if the function does not have it.
    loop: ExpressionId | null;
    visitor: ExpressionId | null;
    stop: ExpressionId | null;
    delivery: Delivery | null;
    stops: List<Stop>;
    reads: IdList<Binding>;
    private ends: Uint32Vector;
    // The fields of the frame of a body that waits.
    fields: FrameFields;
    private partial: Uint32Vector;
    private components: IdList<Expression>;
    // The operation that is translated.
    current: OperationId;
    // By slot: one more than the expression that stands for it, or zero.
    private variables: Uint32Vector;
    // By slot: one more than the expression of its `Space` or `Keep`, or zero.
    private spaces: Uint32Vector;
    private tracked: Uint32Vector;
    private statements: IdList<Statement>;
    private regions: List<ProtectedRegion>;
    private declarations: IdList<Statement>;
    // Several branches can lend the same constant. Share one typed place per activation.
    private constants: PairIndex;
    private first: IdList<Statement>;
    private cells: IdList<Statement>;
    // Where the statements and the open expressions of each open block begin.
    private starts: Uint32Vector;
    private bases: Uint32Vector;
    // The open expressions, in the order of their operations, and how many are inside each other in each of them.
    private open: List<Open>;
    private heights: Uint32Vector;
    private items: List<RoundItem>;
    // Follow a named local reference back to its original place when ordering assignments.
    private aliases: PairIndex;
    // What the current operation took, how much of it was read, its height, and whether all of it can be read late.
    private taken: List<Open>;
    private position: uint32;
    height: uint32;
    late: boolean;

    constructor(link: mut<Link>, slots: uint32) {
        this.link = link;
        this.items = createList<RoundItem>();
        this.aliases = new PairIndex();
        this.loop = null;
        this.visitor = null;
        this.stop = null;
        this.delivery = null;
        this.stops = createList<Stop>();
        this.reads = new IdList<Binding>();
        this.ends = new Uint32Vector(slots);
        this.fields = new FrameFields(slots);
        this.partial = zeros(0);
        this.components = new IdList<Expression>();
        this.current = new Id<OperationRow>(0);
        this.variables = zeros(slots);
        this.spaces = zeros(slots);
        this.tracked = zeros(slots);
        this.statements = new IdList<Statement>();
        this.regions = createList<ProtectedRegion>();
        this.declarations = new IdList<Statement>();
        this.constants = new PairIndex();
        this.first = new IdList<Statement>();
        this.cells = new IdList<Statement>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.bases = new Uint32Vector(0xffff_ffff);
        this.open = createList<Open>();
        this.heights = new Uint32Vector(0xffff_ffff);
        this.taken = createList<Open>();
        this.position = 0;
        this.height = 0;
        this.late = true;
    }

    // Whether the body waits or gives a sequence.
    bindEnd(this: mut<Frame>, slot: SlotId, error: ExpressionId): void {
        if (this.ends.count() === 0) {
            this.ends.extend(this.variables.count());
        }
        this.ends.replace(slot.position, error.position + 1);
    }

    endAt(slot: SlotId): ExpressionId | null {
        if (this.ends.count() === 0) {
            return null;
        }
        const at = this.ends.at(slot.position);
        return at === 0 ? null : new Id<Expression>(at - 1);
    }

    suspends(): boolean {
        return this.fields.frame !== null;
    }

    // A new field of the frame, or null if the body has none.
    field(this: mut<Frame>, wanted: string, type: Id<Type>, value: ExpressionId): ExpressionId | null {
        const frame = this.fields.frame;
        if (frame === null) {
            return null;
        }
        const name = this.fields.add(wanted, type, value);
        return member(this.link.tree, frame, name);
    }

    // What stands for a slot: its variable, the place behind the pointer in it, or a field of an environment.
    openItem(this: mut<Frame>, at: SlotId, value: ExpressionId): void {
        appendRow(this.items, new RoundItem(at, value));
    }
    closeItem(this: mut<Frame>): void {
        popRow(this.items);
    }

    itemAt(at: SlotId): ExpressionId | null {
        for (let i = rowCount(this.items); i > 0; i -= 1) {
            const item = rowAt(this.items, i - 1);
            if (item.at.same(at)) {
                return item.value;
            }
        }
        return null;
    }

    isItem(value: ExpressionId): boolean {
        const count = rowCount(this.items);
        return count !== 0 && rowAt(this.items, count - 1).value.same(value);
    }

    alias(this: mut<Frame>, binding: Id<Binding>, value: ExpressionId): void {
        this.aliases.insert(binding.position, 0, value.position);
    }

    original(binding: Id<Binding>): ExpressionId | null {
        const index = this.aliases.lookup(binding.position, 0);
        return index === null ? null : new Id<Expression>(index);
    }

    settle(this: mut<Frame>, slot: SlotId, value: ExpressionId): void {
        this.variables.replace(slot.position, value.position + 1);
    }

    // From Begin until Complete, a non-contiguous construction owns each field independently.
    beginFields(this: mut<Frame>, slot: SlotId): void {
        if (this.partial.count() === 0) {
            this.partial = zeros(this.variables.count());
        }
        this.partial.replace(slot.position, this.components.count() + 1);
    }

    reserveField(this: mut<Frame>, type: Id<Type>): void {
        const binding = this.link.tree.bindings.add(new Binding(null));
        this.statement(new Variable(binding, type, null));
        this.components.append(reference(this.link.tree, binding));
    }

    component(slot: SlotId, position: uint32): ExpressionId | null {
        const start: uint32 = this.partial.count() === 0 ? 0 : this.partial.at(slot.position);
        return start === 0 ? null : this.components.at(start - 1 + position);
    }

    finishFields(this: mut<Frame>, slot: SlotId): void {
        this.partial.replace(slot.position, 0);
    }

    // Gives a slot a variable that holds this.
    bind(this: mut<Frame>, slot: SlotId, binding: Id<Binding>, held: Held): void {
        const name = reference(this.link.tree, binding);
        const value = behind(this.link.tree, name, held);
        this.settle(slot, value);
    }

    // A slot in a `Space` or in a `Keep`: a variable, or a field of a frame.
    bindSpace(this: mut<Frame>, slot: SlotId, space: ExpressionId, held: Held, keep: boolean): void {
        if (keep) {
            this.tracked.replace(slot.position, 1);
        }
        this.spaces.replace(slot.position, space.position + 1);
        const inside = method0(this.link.tree, space, "at");
        const place = behind(this.link.tree, inside, held);
        this.settle(slot, place);
    }

    // The checked producer initializes only the position, never a pointer.
    bindPosition(this: mut<Frame>, slot: SlotId, field: ExpressionId): void {
        this.spaces.replace(slot.position, field.position + 1);
        const position = method0(this.link.tree, field, "value");
        this.settle(slot, position);
    }

    // The `Space` or the `Keep` of a slot, or null.
    space(slot: SlotId): ExpressionId | null {
        const space = this.spaces.at(slot.position);
        return space === 0 ? null : new Id<Expression>(space - 1);
    }

    // A Keep alone can discharge a storage end after a suspension emptied it.
    trackedSpace(slot: SlotId): ExpressionId | null {
        return this.tracked.at(slot.position) === 0 ? null : this.space(slot);
    }

    variable(slot: SlotId): ExpressionId {
        const value = this.variables.at(slot.position);
        if (value === 0) {
            throw new Error("A slot without a variable");
        }
        return new Id<Expression>(value - 1);
    }

    // Adds the result of the current operation, for a later one that takes it.
    push(this: mut<Frame>, value: Open): void {
        if (literal(this.link.tree, value.value)) {
            return this.add(new Open(value.value, value.type, value.held, true, value.moves), 0);
        }
        const height = this.height + 1;
        if (height <= highest) {
            return this.add(value, height);
        }
        this.flush();
        const named = this.name(value);
        this.add(named, 0);
    }

    private add(this: mut<Frame>, value: Open, height: uint32): void {
        appendRow(this.open, value);
        this.heights.append(height);
    }

    // An operation takes the last open expressions, and then reads them from left to right with `next`.
    take(this: mut<Frame>, count: uint32): void {
        const start = rowCount(this.open) - count;
        this.taken = createList<Open>();
        this.position = 0;
        this.height = 0;
        this.late = true;
        for (let position = start; position < rowCount(this.open); position += 1) {
            const row = rowAt(this.open, position);
            appendRow(this.taken, row);
            if (this.heights.at(position) > this.height) {
                this.height = this.heights.at(position);
            }
        }
        this.truncate(start);
    }

    private truncate(this: mut<Frame>, count: uint32): void {
        while (rowCount(this.open) > count) {
            popRow(this.open);
        }
        this.heights.truncate(count);
    }

    next(this: mut<Frame>): ExpressionId {
        const value = rowAt(this.taken, this.position);
        this.position += 1;
        if (!value.late) {
            this.late = false;
        }
        return value.value;
    }

    private base(): uint32 {
        return this.bases.count() === 0 ? 0 : this.bases.at(this.bases.count() - 1);
    }

    // The open expressions of this block.
    pending(): uint32 {
        return rowCount(this.open) - this.base();
    }

    pop(this: mut<Frame>): Open {
        const height = this.heights.pop();
        if (height > this.height) {
            this.height = height;
        }
        return popRow(this.open);
    }

    // Every open expression of this block that cannot be read late is computed before what comes next.
    flush(this: mut<Frame>): void {
        this.compute(false);
    }

    // Before a release, which ends a place that an open expression could still read.
    settled(this: mut<Frame>): void {
        this.compute(true);
    }

    private compute(this: mut<Frame>, all: boolean): void {
        const start = this.base();
        let rows = createList<Open>();
        for (let position = start; position < rowCount(this.open); position += 1) {
            const row = this.row(position);
            const stays = row.late && (!all || literal(this.link.tree, row.value));
            appendRow(rows, stays ? row : this.name(row));
        }
        this.truncate(start);
        for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
            const row = rowAt(rows, position);
            this.add(row, 0);
        }
    }

    private row(position: uint32): Open {
        return rowAt(this.open, position);
    }

    private name(this: mut<Frame>, value: Open): Open {
        if (value.moves && temporaryName(this.link.tree, value.value)) {
            return value;
        }
        const binding = this.link.tree.bindings.add(new Binding(null));
        const stored = holding(this.link, value.value, value.held);
        this.append(new Variable(binding, value.type, stored));
        const name = reference(this.link.tree, binding);
        return new Open(behind(this.link.tree, name, value.held), value.type, value.held, true, value.moves);
    }

    beginHandler(this: mut<Frame>): void {
        const start = new ProtectedRegion(this.starts.count(), this.written(), this.declarations.count());
        appendRow(this.regions, start);
    }

    private inHandler(): boolean {
        const count = rowCount(this.regions);
        return count > 0 && rowAt(this.regions, count - 1).depth === this.starts.count();
    }

    endHandler(this: mut<Frame>): IdList<Statement> {
        if (!this.inHandler()) {
            throw new Error("Private handler ends in another block");
        }
        this.flush();
        const region = popRow(this.regions);
        const body = this.cut(region.body);
        if (!this.inHandler()) {
            for (let i = region.declarations; i < this.declarations.count(); i += 1) {
                this.statements.append(this.declarations.at(i));
            }
            this.declarations.truncate(region.declarations);
        }
        return move(body);
    }

    private append(this: mut<Frame>, statement: Statement): void {
        if (is<Variable>(statement) && this.inHandler()) {
            const local = new Variable(statement.binding, statement.type, null);
            this.declarations.append(this.link.tree.addStatement(local));
            const value = statement.value;
            if (value === null) {
                return;
            }
            const target = reference(this.link.tree, statement.binding);
            this.statements.append(this.link.tree.addStatement(new Assign(target, value)));
            return;
        }
        const id = this.link.tree.addStatement(statement);
        this.statements.append(id);
    }

    // A loan can outlive the branch that chose it and the step that computed it.
    constantPlace(this: mut<Frame>, id: ConstantId, type: Id<Type>, value: ExpressionId): ExpressionId {
        const known = this.constants.lookup(id.position, 0);
        if (known !== null) {
            return new Id<Expression>(known);
        }
        const place = this.enclosing("constant", type, value);
        this.constants.insert(id.position, 0, place.position);
        return place;
    }

    // Storage that outlives any branch, loop and call of step.
    enclosing(this: mut<Frame>, wanted: string, type: Id<Type>, initial: ExpressionId): ExpressionId {
        const field = this.field(wanted, type, initial);
        if (field !== null) {
            return field;
        }
        const binding = this.link.tree.bindings.add(new Binding(null));
        this.first.append(this.link.tree.addStatement(new Variable(binding, type, initial)));
        return reference(this.link.tree, binding);
    }

    // Check the actual place before its address leaves this scope.
    requireEnclosing(place: ExpressionId): void {
        const row = this.link.tree.expressions.at(place);
        const frame = this.fields.frame;
        if (frame === null) {
            if (is<Reference>(row) && this.first.count() !== 0) {
                const last = this.link.tree.statementAt(this.first.at(this.first.count() - 1));
                if (is<Variable>(last) && last.binding.same(row.binding)) {
                    return;
                }
            }
        } else if (is<Member>(row) && this.fields.count() !== 0) {
            const field = this.fields.row(this.fields.count() - 1);
            if (row.value.same(frame) && field.name === row.name) {
                return;
            }
        }
        throw new Error("Expected storage at function entry or in the frame");
    }

    // Gives an expression a name, so that it can be used more than once.
    keep(this: mut<Frame>, value: ExpressionId, type: Id<Type>): ExpressionId {
        this.flush();
        const binding = this.link.tree.bindings.add(new Binding(null));
        this.append(new Variable(binding, type, value));
        return reference(this.link.tree, binding);
    }

    // How many statements there are, and the statements from there on, which go into a block of their own.
    written(): uint32 {
        return this.statements.count();
    }

    cut(this: mut<Frame>, start: uint32): IdList<Statement> {
        let inside = new IdList<Statement>();
        for (let position = start; position < this.statements.count(); position += 1) {
            inside.append(this.statements.at(position));
        }
        this.statements.truncate(start);
        return move(inside);
    }

    statement(this: mut<Frame>, statement: Statement): void {
        this.flush();
        this.append(statement);
    }

    // A statement that is in the tree already.
    when(this: mut<Frame>, test: ExpressionId, statements: IdList<Statement>): void {
        const yes = this.link.tree.block(statements);
        this.statement(new If(test, yes, null));
    }

    includeAll(this: mut<Frame>, statements: IdList<Statement>): void {
        for (let position: uint32 = 0; position < statements.count(); position += 1) {
            this.include(statements.at(position));
        }
    }

    include(this: mut<Frame>, statement: Id<Statement>): void {
        this.flush();
        this.statements.append(statement);
    }

    // Statements and open expressions belong to a new block until `leave`.
    enter(this: mut<Frame>): void {
        this.starts.append(this.statements.count());
        this.bases.append(rowCount(this.open));
    }

    leave(this: mut<Frame>): IdList<Statement> {
        if (this.pending() !== 0) {
            throw new Error("A value that nothing uses");
        }
        const base = this.base();
        this.truncate(base);
        this.bases.pop();
        const start = this.starts.pop();
        return this.cut(start);
    }

    // The sequence or task keeps an erased address. Give the native
    // storage shell a visible last use after every possible handle end.
    retainCell(this: mut<Frame>, slot: ExpressionId): void {
        this.requireEnclosing(slot);
        if (this.suspends()) {
            return;
        }
        const shell = take(this.link.tree, slot);
        this.cells.append(this.link.tree.addStatement(new Evaluate(shell, false)));
    }

    // The statements of a body that is complete.
    finish(this: mut<Frame>): Block {
        if (this.starts.count() !== 0 || rowCount(this.open) !== 0 || rowCount(this.regions) !== 0) {
            throw new Error("The body is not complete");
        }
        if (this.first.count() === 0) {
            return this.link.tree.block(this.statements);
        }
        if (this.cells.count() !== 0) {
            const body = this.link.tree.block(this.statements);
            const cells = this.link.tree.block(this.cells);
            this.first.append(this.link.tree.addStatement(new Protect(body, null, cells)));
        } else {
            for (let i: uint32 = 0; i < this.statements.count(); i += 1) {
                this.first.append(this.statements.at(i));
            }
        }
        return this.link.tree.block(this.first);
    }
}
