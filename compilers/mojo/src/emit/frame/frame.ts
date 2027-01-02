import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../../platform/format.js";
import type { InstanceKey } from "@core/storage/key";
import { Run } from "../../tree/run.js";
import type { Suggestion } from "@program/targets/selection/suggestions";
import { initialSuffix, valueName } from "../../selection/spelling.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { samePoint, StatementRef, BindingRef } from "@core/bodies/structure";
import type { ExpressionRef, ScopeRef, Point } from "@core/bodies/structure";
import type { ConstantId } from "@core/storage/constant";
import type { ClosureId } from "@core/storage/key";
import { Error, is, move } from "@platform/core";
import type { ImplicitlyCopyable, mut, uint32, borrow, owned } from "@platform/core";
import { appendRow, editRow, popRow, createList, rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import type { Emission, SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Event, Guard, Arrival, EntryKey, Pending } from "@program/targets/control/events";
import { passed } from "./ends.js";
import { eventAt } from "./events.js";
import { integer, binary, truth, member, reference, invoke0, temporaryName, shown } from "./expression.js";
import type { ExpressionId } from "./expression.js";
import { concreteField, converted, exposed, heldOf } from "./held.js";
import type { Link } from "./link.js";
import { exactOrigins, valueType } from "../types/typing.js";
import type { PackedValue } from "../values/packed.js";
import { runtimeUnreached, runtimeBase } from "../../runtime/catalog.js";
import type { Loose, Splits } from "../../selection/flow/splits.js";
import { type Binding, temporary } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { receiver, Receiver, Reference, Take } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { AbsentLiteral } from "../../tree/literal.js";
import { operatorAnd, operatorOr, operatorEqual } from "../../tree/operator.js";
import { Assign, If, Stop, Variable, Inferred } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

export class Home {
    readonly type: Id<Type> | null;
    field: string | null;
    readonly explicitEnd: boolean;
    readonly guarded: boolean;
    // The arrow of a local that is only called.
    readonly arrow: ClosureId | null;
    constructor(
        type: Id<Type> | null,
        field: string | null,
        explicitEnd: boolean,
        guarded: boolean,
        arrow: ClosureId | null,
    ) {
        this.arrow = arrow;
        this.type = type;
        this.field = field;
        this.explicitEnd = explicitEnd;
        this.guarded = guarded;
    }
}

// How many expressions can be inside each other. A deeper one gets a name.

export class Frame {
    emission: Emission;
    terminal: ScopeRef | null;
    position: ExpressionId | null;
    at(): ExpressionId {
        const input = this.position;
        if (input === null) {
            throw new Error("A device call without its position");
        }
        return input;
    }
    link: mut<Link, link>;
    readonly body: borrow<SelectedBody, body>;
    storage: List<Home>;

    context: ActiveRow | null;
    route: FinalRoute | null;
    nativeRoutes: List<FinalRoute>;
    removed: RemovedRange | null;
    contextAt(event: Event): uint32 {
        const active = this.context;
        if (active === null) {
            return 0;
        }
        if (samePoint(active.point, event.point)) {
            return active.index;
        }
        const origin = eventAt(this.body, active.point);
        return event.index(origin.at(active.index).context);
    }
    // The statements of a finished block, in the block that is being written.
    include(this: mut<Frame>, block: Block): void {
        for (let i: uint32 = 0; i < block.count; i += 1) {
            this.statements.append(this.link.tree.statementId(block, i));
        }
    }
    // Whether Mojo can come to the end of the block that is being written.
    passes(): boolean {
        const size = this.statements.count();
        if (size === this.starts.at(this.starts.count() - 1)) {
            return true;
        }
        return passed(this.link, this.link.tree.statementAt(this.statements.at(size - 1)));
    }
    // Mojo asks for an exit where the checked program has none.
    unreached(this: mut<Frame>): void {
        const name = this.link.runtime(runtimeUnreached);
        const callee = reference(this.link.tree, name);
        const stop = invoke0(this.link.tree, callee);
        this.statement(new Stop(stop));
    }
    mark(): uint32 {
        return this.destinations.count();
    }
    seal(this: mut<Frame>): void {
        this.segments.pop();
        this.resumes.pop();
        this.segments.append(this.statements.count());
        this.resumes.append(0);
    }
    private names: Uint32Vector;
    private aliases: Uint32Vector;
    private statements: IdList<Statement>;
    private prefix: IdList<Statement>;
    private scopes: Uint32Vector;
    private declarations: List<List<LocalDeclaration>>;
    private starts: Uint32Vector;
    private destinations: PairIndex;
    private nodes: PairIndex;
    private constants: PairIndex;
    private packedPaths: List<PackedValue>;
    private packedByRead: PairIndex;
    flags: PairIndex;
    samples: List<Snapshot>;
    loops: List<LoopBoundary>;
    catching: List<CatchBoundary>;
    /** The handler that is being written uses the error that it caught. */
    failureRead: boolean;
    /** An exit with a failure leaves the whole body. */
    raises: boolean;
    // The number of places so far that can raise in Mojo.
    loud: uint32;
    resultOrigin: Id<Type> | null;
    returning: ExpressionRef | null;
    loop: ExpressionId | null;
    pendingReturn: ReturnSlot | null;
    aliasesUsed: Uint32Vector;
    // By binding: one for a capture that stands in a Keep.
    captured: Uint32Vector;
    // By binding: one if its name is a native reference and not a pointer.
    references: Uint32Vector;
    /** By binding: one for an operand that owns in the program and here is the loan of a constant. */
    private views: Uint32Vector;
    outer: Uint32Vector;
    environment: ExpressionId | null;
    private segments: Uint32Vector;
    private resumes: Uint32Vector;
    fields: Uint32Vector;
    outstanding: BindingRef | null;
    // Kind of parent (binding or expression), parent, field and home, innermost last.
    private unbuilt: Uint32Vector;
    private blockParts: Uint32Vector;
    private reads: Uint32Vector;
    splits: Splits | null;
    // The records with fields that are there on some ways only.
    loose: Loose | null;

    growing: Growing | null;
    grown: IdList<Expression>;

    // The name of a part of an object that is not finished yet.
    unfinished(root: BindingRef | ExpressionId, field: uint32): ExpressionId | null {
        let nested = false;
        let position: uint32;
        if (is<BindingRef>(root)) {
            position = root.position;
        } else {
            nested = true;
            position = root.position;
        }
        for (let i = this.unbuilt.count(); i > 0; i -= 4) {
            if (
                (this.unbuilt.at(i - 4) === 1) === nested &&
                this.unbuilt.at(i - 3) === position &&
                this.unbuilt.at(i - 2) === field
            ) {
                return new Id<Expression>(this.unbuilt.at(i - 1));
            }
        }
        return null;
    }
    buildPart(this: mut<Frame>, root: BindingRef, field: uint32, value: ExpressionId): ExpressionId {
        const name = this.temporary(value, false);
        this.part(root, field, name);
        return name;
    }
    // A field with a variable of its own from here to the end of the block.
    part(this: mut<Frame>, root: BindingRef | ExpressionId, field: uint32, value: ExpressionId): void {
        if (is<BindingRef>(root)) {
            this.unbuilt.append(0);
            this.unbuilt.append(root.position);
        } else {
            this.unbuilt.append(1);
            this.unbuilt.append(root.position);
        }
        this.unbuilt.append(field);
        this.unbuilt.append(value.position);
    }
    // The object of the constructor is whole, and `self` reaches its fields from here on.
    joined(this: mut<Frame>, root: BindingRef): void {
        for (let i: uint32 = 0; i < this.unbuilt.count(); i += 4) {
            if (this.unbuilt.at(i) === 0 && this.unbuilt.at(i + 1) === root.position) {
                this.unbuilt.replace(i + 1, 0xffff_ffff);
            }
        }
    }
    unfinishedParts(): uint32 {
        return this.unbuilt.count();
    }
    // The object has all of its parts, and its own name reaches them from here on.
    finishParts(this: mut<Frame>, first: uint32): void {
        this.unbuilt.truncate(first);
    }

    reserve(this: mut<Frame>, id: BindingRef): boolean {
        const position = id.position;
        if (
            this.names.at(position) !== 0 ||
            this.aliases.at(position) !== 0 ||
            rowAt(this.storage, position).field !== null ||
            this.outer.at(position) !== 0
        ) {
            return false;
        }
        this.outer.replace(position, 1);
        return true;
    }
    // Whether the name can be used at this point.
    declared(id: BindingRef): boolean {
        const position = id.position;
        return (
            this.names.at(position) !== 0 ||
            this.aliases.at(position) !== 0 ||
            rowAt(this.storage, position).field !== null
        );
    }

    useView(this: mut<Frame>, id: BindingRef, view: boolean): void {
        this.views.replace(id.position, view ? 1 : 2);
    }

    hasView(id: BindingRef): boolean {
        const mode = this.views.at(id.position);
        return mode === 0 ? this.body.binding(id).mode.read() : mode === 1;
    }

    kept(id: BindingRef): boolean {
        if (this.aliases.at(id.position) !== 0) {
            return this.captured.at(id.position) !== 0;
        }
        return rowAt(this.storage, id.position).guarded || this.outer.at(id.position) === 1;
    }
    // The arrow of a local that is only called.
    arrow(id: BindingRef): ClosureId | null {
        this.body.binding(id);
        return rowAt(this.storage, id.position).arrow;
    }
    proposed(this: mut<Frame>, names: Suggestion): Id<Binding> {
        let binding = temporary(this.link.names.spelling.value(valueName(names, 0)), initialSuffix(names));
        const count = names.count();
        if (count > 1) {
            const start = rowCount(this.link.tree.alternatives);
            for (let i: uint32 = 1; i < count; i += 1) {
                const word = this.link.names.spelling.value(valueName(names, i));
                appendRow(this.link.tree.alternatives, word);
            }
            binding.alternatives = new Run<string>(start, count - 1);
        }
        return this.link.tree.bindings.add(binding);
    }

    passing(this: mut<Frame>, name: Id<Binding>, declared: TypeId | null): void {
        const key = this.body.id;
        if (
            this.link.variables !== null &&
            declared !== null &&
            is<Id<InstanceKey>>(key) &&
            this.link.names.families.passes(this.link.program, this.link.layout, key, declared)
        ) {
            this.link.tree.markPassing(name);
        }
    }

    name(this: mut<Frame>, id: BindingRef): Id<Binding> {
        const row = this.body.binding(id);
        const known = this.names.at(id.position);
        if (known !== 0) {
            return new Id<Binding>(known - 1);
        }
        const choices = row.names;
        const declared = row.mode.owned() ? row.declared : null;
        const name = row.name === null ? this.proposed(choices) : this.link.localName(row.name);
        this.names.replace(id.position, name.position + 1);
        this.passing(name, declared);
        return name;
    }
    bind(this: mut<Frame>, id: BindingRef, value: ExpressionId): void {
        this.body.binding(id);
        this.aliases.replace(id.position, value.position + 1);
        this.aliasesUsed.replace(id.position, 0);
    }
    // An exit gives its payload a name in its own block. The other exits do not see that name.
    alias(id: BindingRef): uint32 {
        return this.aliases.at(id.position);
    }
    restore(this: mut<Frame>, id: BindingRef, alias: uint32): void {
        this.aliases.replace(id.position, alias);
    }
    home(this: mut<Frame>, id: BindingRef): ExpressionId {
        this.body.binding(id);
        const alias = this.aliases.at(id.position);
        if (alias !== 0) {
            this.aliasesUsed.replace(id.position, 1);
            return new Id<Expression>(alias - 1);
        }
        const field = rowAt(this.storage, id.position).field;
        if (field !== null) {
            this.fields.replace(id.position, 1);
            const self = this.link.tree.addExpression(receiver);
            const place = member(this.link.tree, self, field);
            const type = rowAt(this.storage, id.position).type;
            return type === null ? place : concreteField(this.link, type, place);
        }
        const name = this.name(id);
        return reference(this.link.tree, name);
    }
    choice(this: mut<Frame>, test: ExpressionId): ExpressionId {
        const name = this.link.tree.bindings.add(temporary("condition", 1));
        const initial = truth(this.link.tree, false);
        this.prefix.append(this.link.tree.addStatement(new Inferred(name, initial, false)));
        const selected = reference(this.link.tree, name);
        this.statement(new Assign(selected, test));
        return selected;
    }
    // A variable at the start of the step, which every part of the step sees.
    reserveChoice(this: mut<Frame>, value: owned<Statement>): void {
        this.prefix.append(this.link.tree.addStatement(move(value)));
    }
    previousRead(binding: Id<Binding>): ExpressionId | null {
        for (let i = this.reads.count(); i !== 0; i -= 3) {
            if (this.reads.at(i - 1) !== this.starts.count()) {
                break;
            }
            if (this.reads.at(i - 3) === binding.position) {
                return new Id<Expression>(this.reads.at(i - 2));
            }
        }
        return null;
    }

    nameRead(this: mut<Frame>, binding: Id<Binding> | null, value: ExpressionId): ExpressionId {
        const word = binding === null ? "value" : this.link.tree.bindings.at(binding).suggestion;
        const name = this.link.localName(concat(word, "Read"));
        this.statement(new Inferred(name, value, true));
        const view = reference(this.link.tree, name);
        if (binding !== null) {
            this.reads.append(binding.position);
            this.reads.append(view.position);
            this.reads.append(this.starts.count());
        }
        return view;
    }

    temporary(this: mut<Frame>, value: ExpressionId, loan: boolean): ExpressionId {
        const row = this.link.tree.expressions.at(value);
        // `None` alone has no type that a name could keep. A value that leaves a temporary name can stay under it.
        if (is<AbsentLiteral>(row) || (loan && is<Reference | Receiver>(row))) {
            return value;
        }
        if (is<Take>(row) && !loan && temporaryName(this.link.tree, row.place)) {
            return row.place;
        }
        const name = this.link.tree.bindings.add(temporary("value", 1));
        if (!loan && is<Take>(row) && this.link.tree.passes(row.place)) {
            this.link.tree.markPassing(name);
        }
        this.keepLoan(name, value);
        this.statement(new Inferred(name, value, loan));
        return reference(this.link.tree, name);
    }
    packedValue(this: mut<Frame>, path: PackedValue): ExpressionId {
        const index = rowCount(this.packedPaths);
        this.packedByRead.insert(path.value.position, 0, index);
        appendRow(this.packedPaths, path);
        return path.value;
    }
    packed(this: Frame, value: ExpressionId): PackedValue | null {
        const index = this.packedByRead.lookup(value.position, 0);
        return index === null ? null : rowAt(this.packedPaths, index);
    }
    constantPlace(this: mut<Frame>, id: ConstantId, type: Id<Type>, value: ExpressionId): ExpressionId {
        const known = this.constants.lookup(id.position, 0);
        if (known !== null) {
            return new Id<Expression>(known);
        }
        const name = this.link.tree.bindings.add(temporary("constant", 1));
        this.prefix.append(this.link.tree.addStatement(new Variable(name, type, value)));
        const result = reference(this.link.tree, name);
        this.constants.insert(id.position, 0, result.position);
        return result;
    }
    constructor(link: mut<Link>, body: SelectedBody, storage: owned<List<Home>>, cleanup: Cleanup) {
        this.link = link;
        this.position = null;
        this.terminal = null;
        this.body = body;
        this.emission = body.emission(cleanup);
        this.storage = move(storage);

        this.context = null;
        this.route = null;
        this.nativeRoutes = createList<FinalRoute>();
        this.removed = null;
        this.names = zeros(rowCount(body.bindings));
        this.aliases = zeros(rowCount(body.bindings));
        this.aliasesUsed = zeros(rowCount(body.bindings));
        this.references = zeros(rowCount(body.bindings));
        this.views = zeros(rowCount(body.bindings));
        this.captured = zeros(rowCount(body.bindings));
        this.outer = zeros(rowCount(body.bindings));
        this.statements = new IdList<Statement>();
        this.prefix = new IdList<Statement>();
        this.scopes = zeros(body.canSuspend ? rowCount(cleanup.regions) : 0);
        this.declarations = createList<List<LocalDeclaration>>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.unbuilt = new Uint32Vector(0xffff_ffff);
        this.blockParts = new Uint32Vector(0xffff_ffff);
        this.reads = new Uint32Vector(0xffff_ffff);
        this.splits = null;
        this.loose = null;
        this.growing = null;
        this.grown = new IdList<Expression>();
        this.destinations = new PairIndex();
        this.nodes = new PairIndex();
        this.constants = new PairIndex();
        this.packedPaths = createList<PackedValue>();
        this.packedByRead = new PairIndex();
        this.flags = new PairIndex();
        this.samples = createList<Snapshot>();
        this.loops = createList<LoopBoundary>();
        this.catching = createList<CatchBoundary>();
        this.raises = false;
        this.loud = 0;
        this.failureRead = false;
        this.resultOrigin = null;
        this.returning = null;
        this.loop = null;
        this.environment = null;
        this.pendingReturn = null;
        this.segments = new Uint32Vector(0xffff_ffff);
        this.resumes = new Uint32Vector(0xffff_ffff);
        this.fields = zeros(rowCount(body.bindings));
        this.outstanding = null;
    }
    enter(this: mut<Frame>, scope: ScopeRef): void {
        if (this.body.canSuspend) {
            this.scopes.replace(scope.position, this.starts.count());
        }
    }
    prepend(this: mut<Frame>, id: BindingRef, value: owned<Statement>): void {
        const statement = this.link.tree.addStatement(move(value));
        const binding = this.body.binding(id);
        if (this.body.canSuspend && binding.declaration !== null) {
            const depth = this.scopes.at(binding.scope.position);
            if (depth !== 0) {
                appendRow(editRow(this.declarations, depth - 1), new LocalDeclaration(id, statement));
                return;
            }
        }
        this.prefix.append(statement);
    }
    statement(this: mut<Frame>, value: owned<Statement>): void {
        if (is<Variable>(value) && exactOrigins(this.link, value.type)) {
            this.exactVariable(value);
        } else if (is<Assign>(value)) {
            this.assign(value);
        } else {
            this.statements.append(this.link.tree.addStatement(move(value)));
        }
    }

    private exactVariable(this: mut<Frame>, row: Variable): void {
        this.link.tree.markExact(row.binding, row.type);
        const given = row.value;
        const value = given === null ? null : converted(this.link, row.type, given);
        this.statements.append(this.link.tree.addStatement(new Variable(row.binding, row.type, value)));
    }

    private assign(this: mut<Frame>, row: Assign): void {
        const target = this.link.tree.expressions.at(row.target);
        const type = is<Reference>(target) ? this.link.tree.exactType(target.binding) : null;
        const value = type === null ? row.value : converted(this.link, type, row.value);
        this.statements.append(this.link.tree.addStatement(new Assign(row.target, value)));
    }
    // Take a single declaration, retaining the complete sequence otherwise.
    takeDeclaration(this: mut<Frame>, start: uint32): Variable | null {
        if (this.statements.count() !== start + 1) {
            return null;
        }
        const row = this.link.tree.statementAt(this.statements.at(start));
        if (!is<Variable>(row)) {
            return null;
        }
        this.statements.truncate(start);
        return row;
    }

    writtenId(position: uint32): Id<Statement> {
        return this.statements.at(position);
    }

    written(): uint32 {
        return this.statements.count();
    }
    // An answer is read before the statements that were written since `start`. They can end what it reads.
    // A name of a loan of a parameter is such a loan as well.
    private keepLoan(this: mut<Frame>, name: Id<Binding>, value: ExpressionId): void {
        const parameter = this.link.tree.loanOf(value);
        if (parameter !== null) {
            this.link.tree.markLoan(name, parameter);
        }
    }
    answered(this: mut<Frame>, start: uint32, value: ExpressionId): ExpressionId {
        const count = this.statements.count();
        const row = this.link.tree.expressions.at(value);
        if (count <= start || is<Reference>(row) || this.link.tree.form(value).literal) {
            return value;
        }
        const name = this.link.tree.bindings.add(temporary("result", 1));
        this.keepLoan(name, value);
        let items = new IdList<Statement>();
        items.append(this.link.tree.addStatement(new Inferred(name, value, false)));
        for (let i = start; i < count; i += 1) {
            items.append(this.statements.at(i));
        }
        this.statements.truncate(start);
        for (let i: uint32 = 0; i < items.count(); i += 1) {
            this.statements.append(items.at(i));
        }
        return reference(this.link.tree, name);
    }
    local(this: mut<Frame>, id: BindingRef): ExpressionId {
        const raw = this.home(id);
        const row = this.body.binding(id);
        let value = raw;
        if (this.kept(id)) {
            value = shown(this.link.tree, raw, "at");
            this.link.tree.markKept(value, raw);
        }
        if (this.aliases.at(id.position) !== 0 || this.references.at(id.position) !== 0) {
            return value;
        }
        const held = heldOf(this.link, row.declared, row.type, row.mode);
        return exposed(this.link, value, held);
    }
    destination(this: mut<Frame>, point: Point, context: uint32): uint32 {
        const side: uint32 = is<StatementRef>(point.node) ? 0 : 1;
        const node = point.node;
        const position = is<StatementRef>(node) ? node.position : node.position;
        const key = position * 2 + side;
        let phase = this.nodes.lookup(key, point.phase);
        if (phase === null) {
            phase = this.nodes.count();
            this.nodes.insert(key, point.phase, phase);
        }
        const found = this.destinations.lookup(phase, context);
        if (found !== null) {
            return found;
        }
        const label = this.destinations.count() + 1;
        this.destinations.insert(phase, context, label);
        return label;
    }
    segment(this: mut<Frame>, state: ExpressionId, next: uint32): void {
        const start = this.segments.pop();
        const prior = this.resumes.pop();
        if (start !== this.statements.count()) {
            let items = new IdList<Statement>();
            for (let i = start; i < this.statements.count(); i += 1) {
                items.append(this.statements.at(i));
            }
            this.statements.truncate(start);
            const zero = integer(this.link.tree, 0);
            let test = binary(this.link.tree, operatorEqual, state, zero);
            if (prior !== 0) {
                const label = integer(this.link.tree, prior);
                const delivery = binary(this.link.tree, operatorEqual, state, label);
                test = binary(this.link.tree, operatorOr, test, delivery);
            }
            const first = this.link.tree.statementAt(items.at(0));
            if (items.count() === 1 && is<If>(first) && first.no === null && !this.link.tree.remarks.has(items.at(0))) {
                const combined = binary(this.link.tree, operatorAnd, test, first.test);
                this.statement(new If(combined, first.yes, null));
            } else {
                const block = this.link.tree.block(items);
                this.statement(new If(test, block, null));
            }
        }
        this.segments.append(this.statements.count());
        this.resumes.append(next);
    }
    begin(this: mut<Frame>): void {
        if (this.body.canSuspend) {
            appendRow(this.declarations, createList<LocalDeclaration>());
        }
        this.segments.append(this.statements.count());
        this.resumes.append(0);
        this.starts.append(this.statements.count());
        this.blockParts.append(this.unbuilt.count());
    }
    end(this: mut<Frame>): Block {
        this.segments.pop();
        this.resumes.pop();
        const start = this.starts.pop();
        this.unbuilt.truncate(this.blockParts.pop());
        while (this.reads.count() !== 0 && this.reads.at(this.reads.count() - 1) > this.starts.count()) {
            const left = this.reads.count() - 3;
            this.reads.truncate(left);
        }
        let items = new IdList<Statement>();
        if (this.starts.count() === 0) {
            for (let i: uint32 = 0; i < this.prefix.count(); i += 1) {
                items.append(this.prefix.at(i));
            }
            this.prefix.truncate(0);
        }
        if (this.body.canSuspend) {
            const declarations = popRow(this.declarations);
            for (let i: uint32 = 0; i < rowCount(declarations); i += 1) {
                const local = rowAt(declarations, i);
                items.append(local.statement);
                // Another route through the same finally emits a different native block.
                this.outer.replace(local.binding.position, 0);
                this.names.replace(local.binding.position, 0);
            }
        }
        for (let i = start; i < this.statements.count(); i += 1) {
            items.append(this.statements.at(i));
        }
        this.statements.truncate(start);
        return this.link.tree.block(items);
    }
}

export class Snapshot implements ImplicitlyCopyable {
    readonly key: Guard;
    readonly value: ExpressionId;
    constructor(key: Guard, value: ExpressionId) {
        this.key = key;
        this.value = value;
    }
}

export class Crossing implements ImplicitlyCopyable {
    readonly loop: StatementRef;
    readonly again: boolean;
    constructor(loop: StatementRef, again: boolean) {
        this.loop = loop;
        this.again = again;
    }
}

export class LoopBoundary {
    readonly loop: StatementRef;
    readonly signal: Id<Binding>;
    crossings: List<Crossing>;
    advance: Assign | null;
    constructor(loop: StatementRef, signal: Id<Binding>) {
        this.loop = loop;
        this.signal = signal;
        this.crossings = createList<Crossing>();
        this.advance = null;
    }
}

// Where the returns of a protected body put their value. Without a place the finalizer replaces every return.
export class ReturnSlot implements ImplicitlyCopyable {
    readonly value: ExpressionId | null;
    readonly boundary: StatementRef | null;
    constructor(value: ExpressionId | null, boundary: StatementRef | null) {
        this.value = value;
        this.boundary = boundary;
    }
}

// The rest of an exit, which runs behind the `try` that the exit leaves.
export class DeferredExit implements ImplicitlyCopyable {
    readonly entry: EntryKey;
    readonly pending: Pending;
    readonly arrival: Arrival;
    readonly context: ActiveRow | null;
    constructor(entry: EntryKey, pending: Pending, arrival: Arrival, context: ActiveRow | null) {
        this.entry = entry;
        this.pending = pending;
        this.arrival = arrival;
        this.context = context;
    }
}

// A native `try` with a handler. Scopes before `inner` stand outside of it.
export class CatchBoundary {
    readonly loop: StatementRef;
    readonly inner: uint32;
    readonly selector: ExpressionId;
    exits: List<DeferredExit>;
    constructor(loop: StatementRef, inner: uint32, selector: ExpressionId) {
        this.loop = loop;
        this.inner = inner;
        this.selector = selector;
        this.exits = createList<DeferredExit>();
    }
}

export class ActiveRow implements ImplicitlyCopyable {
    readonly point: Point;
    readonly index: uint32;
    constructor(point: Point, index: uint32) {
        this.point = point;
        this.index = index;
    }
}

export class FinalRoute implements ImplicitlyCopyable {
    readonly target: StatementRef;
    readonly boundary: StatementRef;
    readonly selector: ExpressionId;
    constructor(target: StatementRef, boundary: StatementRef, selector: ExpressionId) {
        this.target = target;
        this.boundary = boundary;
        this.selector = selector;
    }
}

// The base of this frame with the type of its result, also where the frame has origins of its own.
export function concreteBase(frame: mut<Frame>): ExpressionId {
    const self = frame.link.tree.addExpression(receiver);
    const field = member(frame.link.tree, self, "base");
    const inner = frame.link.program.types.argument(frame.body.signature.result.type, 0);
    const value = valueType(frame.link, inner);
    const binding = frame.link.runtime(runtimeBase);
    const form = frame.link.typeOf1(binding, value);
    return concreteField(frame.link, form, field);
}

export class RemovedRange implements ImplicitlyCopyable {
    readonly at: Point;
    readonly action: ExpressionId;
    constructor(at: Point, action: ExpressionId) {
        this.at = at;
        this.action = action;
    }
}

class LocalDeclaration implements ImplicitlyCopyable {
    readonly binding: BindingRef;
    readonly statement: Id<Statement>;
    constructor(binding: BindingRef, statement: Id<Statement>) {
        this.binding = binding;
        this.statement = statement;
    }
}

export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    readonly place: ExpressionId;
    constructor(store: StatementRef, place: ExpressionId) {
        this.store = store;
        this.place = place;
    }
}
