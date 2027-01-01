import { kindUnion } from "@types/domains/domains";
import { Temporary } from "../../tree/binding.js";
import { primaryWord } from "./bindings.js";
import { fieldRole, liveRole, fieldNames } from "@program/targets/selection/suggestions";
import { routineStorage } from "../types/generic.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "@platform/core";
import {
    Assign,
    Branch,
    Declare,
    Finish,
    Hold,
    HoldArm,
    Jump,
    LoopHead,
    type Resume,
    type Statement,
    Storage,
    Store,
    localJump,
    repeatLoop,
    ErrorValue,
    Return,
} from "../../tree/statement.js";
import { type List, appendRow, createList, replaceRow, rowAt, rowCount } from "@platform/list";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { PairIndex } from "@base/identity/pair-index";
import { Binding } from "../../tree/binding.js";
import { Parameter, Type } from "../../tree/type.js";
import { environmentName } from "../../layout/environment.js";
import { concat } from "../../platform/format.js";
import { publicIdentifier, RustNames } from "../../selection/names.js";
import { Forms, contentType, wholeType } from "../types/typing.js";
import type { Source } from "./source.js";
import type { FinalizeAt, Guard, Location, Use } from "@program/targets/control/events";
import type { ClosureId, ClosureKey } from "@core/storage/key";
import {
    type BindingRef,
    type ExpressionRef,
    Point,
    type ScopeRef,
    StatementRef,
    samePoint,
} from "@core/bodies/structure";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Emission, SelectedBody } from "@program/targets/control/bodies";
import type { Block } from "../../tree/block.js";
import { type Home, Origins, localMode } from "./bindings.js";
import type { Tree } from "../../tree/tree.js";
import { Id } from "@base/identity/id";
import { Address, Element, type Expression, Field, Load, Optional, Truth, Variable } from "../../tree/expression.js";
import { ArmAccess, HeldArms, armPrefix, armRows, writesArm } from "./arms.js";
import { SeparatedFields } from "./separated.js";
import { type PassingMode, ownedPassing } from "@types/rows/type-rows";

export type ExpressionId = Id<Expression>;

export class FinalizerRoute implements ImplicitlyCopyable {
    readonly entry: FinalizeAt;
    readonly resume: Resume;
    readonly after: Point | null;
    readonly raises: boolean;
    constructor(entry: FinalizeAt, resume: Resume, after: Point | null, raises: boolean) {
        this.entry = entry;
        this.resume = resume;
        this.after = after;
        this.raises = raises;
    }
}

// The store whose value is being written, and its place.
export class Growing implements ImplicitlyCopyable {
    readonly store: StatementRef;
    readonly place: ExpressionId;

    constructor(store: StatementRef, place: ExpressionId) {
        this.store = store;
        this.place = place;
    }
}

// The last write of a flag: its place in the open blocks, its statement and the value.
class FlagWrite implements ImplicitlyCopyable {
    readonly at: uint32;
    readonly statement: uint32;
    readonly value: boolean;

    constructor(at: uint32, statement: uint32, value: boolean) {
        this.at = at;
        this.statement = statement;
        this.value = value;
    }
}

export class Frame {
    decisions: PairIndex;
    closedPatterns: PairIndex;
    wholeInputs: PairIndex;
    requirements: PairIndex;
    readBase: ExpressionRef | null;
    initialRead: ExpressionRef | null;
    // Restore the enclosing suggestion after each nested expression.
    suggestion: ExpressionRef | null;
    origins: Origins;
    growing: Growing | null;
    emission: Emission;
    tree: mut<Tree, tree>;
    readonly owner: uint32;
    readonly storage: List<Home>;
    context: FinalizeAt | null;
    /** The item that a yield outside a finalizer hands over while it waits. The sequence ends it, also when it closes. */
    offered: BindingRef | null;
    usesPending: boolean;
    insideFinalizer: boolean;
    // The first route of the protected body that is being written.
    firstRoute: uint32;
    boundary: StatementRef | Point | null;
    prefix: Block | null;
    prefixExits: boolean;
    assembled: boolean;
    observedPart: boolean;
    callsSelf: boolean;
    private leaves: boolean;
    private boundScopes: Uint32Vector;
    private blocks: Uint32Vector;
    private pending: IdList<Statement>;
    private choices: uint32;
    private branches: uint32;
    private prefixStores: PairIndex;
    private starts: PairIndex;
    private reservations: IdList<Statement>;
    private guardedSaves: PairIndex;
    private lentArms: PairIndex;
    private direct: PairIndex;
    private flags: PairIndex;
    private flagRows: PairIndex;
    private flagWrites: List<FlagWrite>;
    private parts: PairIndex;
    private handlers: PairIndex;
    sample: PairIndex;
    routes: List<FinalizerRoute>;
    private loops: Uint32Vector;
    private loopNames: List<string | null>;
    private labels: uint32;
    private labelsAtLoop: Uint32Vector;
    private exits: Uint32Vector;
    // 0 direct, 1 step available, 2 local step jumps, 3 crossed a loop or label.
    private continues: Uint32Vector;
    arms: HeldArms;
    separated: SeparatedFields;
    // The number of expressions at the last statement of each open block.
    private settled: Uint32Vector;
    environment: Id<Binding> | null;
    readonly first: uint32;
    bindDirect(this: mut<Frame>, home: BindingRef, value: ExpressionRef, target: ClosureId): void {
        this.direct.insert(home.position, 0, target.position);
        this.direct.insert(value.position, 1, target.position);
    }
    directRecord(value: ExpressionRef): boolean {
        return this.direct.lookup(value.position, 1) !== null;
    }
    directTarget(home: BindingRef): ClosureId | null {
        const target = this.direct.lookup(home.position, 0);
        return target === null ? null : new Id<ClosureKey>(target);
    }
    binds(scope: ScopeRef): boolean {
        return (
            scope.owner.serial === this.owner &&
            scope.position < this.boundScopes.count() &&
            this.boundScopes.at(scope.position) !== 0
        );
    }
    name(id: BindingRef): Id<Binding> {
        if (id.owner.serial !== this.owner || id.position >= rowCount(this.storage)) {
            throw new Error("Invalid Rust binding reference");
        }
        return new Id<Binding>(this.first + id.position);
    }
    // How the checked program holds the value at this name. Null for a name of the writer.
    private heldMode(page: Source, name: Id<Binding>): PassingMode | null {
        const index = name.position - this.first;
        const named = name.position >= this.first && index < rowCount(this.storage);
        if (named && page.layout.valueBinding(page.body.number, index)) {
            return ownedPassing;
        }
        return named ? localMode(page.layout, rowAt(page.body.bindings, index)) : null;
    }
    // Whether the checked program holds a shared loan at this name.
    lentRead(page: Source, name: Id<Binding>): boolean {
        const mode = this.heldMode(page, name);
        return mode !== null && mode.read();
    }
    // Rust moves a changing loan where it copies a shared one.
    lentChange(page: Source, name: Id<Binding>): boolean {
        const mode = this.heldMode(page, name);
        return mode !== null && mode.mutable();
    }
    expression(this: mut<Frame>, value: owned<Expression>): ExpressionId {
        return this.tree.expressions.add(move(value));
    }
    flag(this: mut<Frame>, guard: Guard): Id<Binding> {
        const scope = guard.scope.position;
        const found = this.flags.lookup(scope, guard.position);
        if (found !== null) {
            return new Id<Binding>(found);
        }
        const id = this.tree.bindings.add(
            new Binding(null, new Temporary("live", primaryWord(liveRole.names(null))), false, null),
        );
        this.flags.insert(scope, guard.position, id.position);
        return id;
    }
    // Writes a flag, unless this block has just given it the same value.
    mark(this: mut<Frame>, name: Id<Binding>, value: boolean): void {
        const row = this.flagRows.lookup(name.position, 0);
        const last = row === null ? null : rowAt(this.flagWrites, row);
        const start = this.blocks.at(this.blocks.count() - 1);
        if (last !== null && last.value === value && last.at >= start && last.at < this.pending.count()) {
            if (this.pending.at(last.at).position === last.statement) {
                return;
            }
        }
        const place = this.pending.count();
        const truth = this.expression(new Truth(value));
        this.statement(new Assign(name, truth));
        if (this.pending.count() > place) {
            const write = new FlagWrite(place, this.pending.at(place).position, value);
            if (row === null) {
                this.flagRows.insert(name.position, 0, rowCount(this.flagWrites));
                appendRow(this.flagWrites, write);
            } else {
                replaceRow(this.flagWrites, row, write);
            }
        }
    }
    wholeBinding(page: Source, id: BindingRef): boolean {
        const row = page.body.binding(id);
        if (!page.program.types.kind(row.type).same(kindUnion)) {
            return false;
        }
        return page.wholeBinding(id) || (row.lendInitial && row.mode.owned() && this.tree.reference(this.name(id)));
    }

    type(this: mut<Frame>, page: Source, id: BindingRef): Type {
        const closure = this.directTarget(id);
        if (closure !== null) {
            return new Type(concat("crate::tsonic_types::", environmentName(closure)), null, null, null);
        }
        const binding = page.body.binding(id);
        const forms = new Forms(page.program, page.layout);
        const mode = page.layout.valueBinding(page.body.number, id.position)
            ? ownedPassing
            : localMode(page.layout, binding);
        const type =
            this.wholeBinding(page, id) || page.layout.referenceBinding(page.body.number, id.position)
                ? wholeType(this.tree, forms, binding.type)
                : contentType(this.tree, forms, binding.type, mode, false);
        if (type === null) {
            throw new Error("Missing Rust storage type");
        }
        return routineStorage(this.tree, page, binding.declared, binding.type, type);
    }

    constructor(tree: mut<Tree>, body: SelectedBody, cleanup: Cleanup, storage: owned<List<Home>>) {
        this.armTest = null;
        this.armTaken = false;
        this.armDepth = 0;
        this.armFirst = 0;
        this.decisions = new PairIndex();
        this.closedPatterns = new PairIndex();
        this.wholeInputs = new PairIndex();
        this.requirements = new PairIndex();
        this.readBase = null;
        this.initialRead = null;
        this.suggestion = null;
        this.origins = new Origins();
        this.first = tree.bindings.count() - rowCount(storage);
        this.tree = tree;
        this.owner = body.owner.serial;
        this.emission = body.emission(cleanup);
        this.storage = move(storage);

        this.context = null;
        this.offered = null;
        this.usesPending = false;
        this.insideFinalizer = false;
        this.firstRoute = 0;
        this.boundary = null;
        this.prefix = null;
        this.prefixExits = false;
        this.assembled = false;
        this.observedPart = false;
        this.callsSelf = false;
        this.leaves = false;
        this.boundScopes = new Uint32Vector(0xffff_ffff);
        this.blocks = new Uint32Vector(0xffff_ffff);
        this.pending = new IdList<Statement>();
        this.choices = 0;
        this.branches = 0;
        this.prefixStores = new PairIndex();
        this.starts = new PairIndex();
        this.reservations = new IdList<Statement>();
        this.guardedSaves = new PairIndex();
        this.lentArms = new PairIndex();
        this.direct = new PairIndex();
        this.flags = new PairIndex();
        this.flagRows = new PairIndex();
        this.flagWrites = createList<FlagWrite>();
        this.parts = new PairIndex();
        this.handlers = new PairIndex();
        this.sample = new PairIndex();
        this.routes = createList<FinalizerRoute>();
        this.loops = new Uint32Vector(0xffff_ffff);
        this.loopNames = createList<string | null>();
        this.labels = 0;
        this.labelsAtLoop = new Uint32Vector(0xffff_ffff);
        this.exits = new Uint32Vector(0xffff_ffff);
        this.continues = new Uint32Vector(0xffff_ffff);
        this.arms = new HeldArms();
        this.separated = new SeparatedFields();
        this.separated.open();
        this.settled = new Uint32Vector(0xffff_ffff);
        const written = this.tree.expressions.count();
        this.settled.append(written);
        this.growing = null;
        this.environment = null;
        this.blocks.append(0);
        this.arms.open(0);
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const binding = rowAt(body.bindings, i);
            if (binding.declaration === null) {
                continue;
            }
            const scope = binding.scope.position;
            this.boundScopes.extend(scope + 1);
            this.boundScopes.replace(scope, 1);
        }
    }
    // A labelled block separates a loop from a jump inside of the block.
    openLabel(this: mut<Frame>): void {
        this.labels += 1;
    }
    closeLabel(this: mut<Frame>): void {
        this.labels -= 1;
    }
    held(name: Id<Binding>): ExpressionId | null {
        const count = this.pending.count();
        if (this.blocks.count() === 0 || count <= this.blocks.at(this.blocks.count() - 1)) {
            return null;
        }
        const last = this.tree.statementAt(this.pending.at(count - 1));
        if (
            !is<Hold>(last) ||
            !last.target.same(name) ||
            last.authored ||
            last.annotation !== null ||
            last.variant !== null
        ) {
            return null;
        }
        return last.value;
    }

    unhold(this: mut<Frame>, name: Id<Binding>, inline: boolean): ExpressionId | null {
        let value = this.held(name);
        const count = this.pending.count();
        const reserved = this.reservations.count();
        if (
            value === null &&
            inline &&
            this.choices !== 0 &&
            reserved !== 0 &&
            this.blocks.count() !== 0 &&
            count > this.blocks.at(this.blocks.count() - 1)
        ) {
            const last = this.tree.statementAt(this.pending.at(count - 1));
            const slot = this.tree.statementAt(this.reservations.at(reserved - 1));
            if (
                is<Assign>(last) &&
                !last.authored &&
                !last.assembly &&
                last.target.same(name) &&
                is<Declare>(slot) &&
                !slot.authored &&
                slot.variable.name.same(name) &&
                this.tree.reads(name) === 1
            ) {
                this.reservations.truncate(reserved - 1);
                value = last.value;
            }
        }
        if (value !== null) {
            this.pending.truncate(count - 1);
            if (inline) {
                this.tree.substitute(name, value);
            }
        }
        return value;
    }
    private activeName(label: uint32): string | null {
        for (let depth = this.loops.count(); depth > 0; depth -= 1) {
            if (this.loops.at(depth - 1) === label) {
                return rowAt(this.loopNames, depth - 1);
            }
        }
        return null;
    }
    private loopName(source: string | null): string | null {
        if (source === null) {
            return null;
        }
        if (this.loops.count() === 0) {
            return publicIdentifier(source);
        }
        let names = new RustNames();
        names.reserve("", source);
        for (let depth: uint32 = 0; depth < this.loops.count(); depth += 1) {
            const used = rowAt(this.loopNames, depth);
            if (used !== null) {
                names.occupy("", used);
            }
        }
        return names.claim("", source);
    }
    openLoop(this: mut<Frame>, label: uint32, direct: boolean, source: string | null): void {
        const name = this.loopName(source);
        const at = this.loops.count();
        if (at === rowCount(this.loopNames)) {
            appendRow(this.loopNames, name);
        } else {
            replaceRow(this.loopNames, at, name);
        }
        this.loops.append(label);
        this.arms.openLoop(this.pending.count());
        this.labelsAtLoop.append(this.labels);
        this.exits.extend(label + 1);
        this.continues.extend(label + 1);
        this.exits.replace(label, 0);
        this.continues.replace(label, direct ? 0 : 1);
    }
    closeLoop(
        this: mut<Frame>,
        label: uint32,
        prepare: Block,
        test: ExpressionId | null,
        counter: Id<Binding> | null,
    ): LoopHead {
        this.labelsAtLoop.pop();
        this.arms.closeLoop();
        if (this.loops.pop() !== label) {
            throw new Error("Unbalanced Rust loop");
        }
        let head = new LoopHead(prepare, test, this.exits.at(label) !== 0, this.continues.at(label) > 1);
        head.counter = this.continues.at(label) === 3 ? null : counter;
        const name = rowAt(this.loopNames, this.loops.count());
        if (head.outer && name !== null) {
            head.name = name;
            this.tree.reserveLabel(name);
        }
        return head;
    }
    cross(this: mut<Frame>, at: StatementRef | Point): void {
        const cut = this.boundary;
        if (cut === null) {
            return;
        }
        if (is<StatementRef>(cut)) {
            if (!is<StatementRef>(at) || at.owner.serial !== cut.owner.serial || at.position !== cut.position) {
                return;
            }
        } else if (!is<Point>(at) || !samePoint(cut, at)) {
            return;
        }
        // The supplied cut lies on the straight path. Enclosing lexical
        // scopes close in the continuation at their original departures.
        this.arms.settle(this.tree, 0);
        let prefix = new IdList<Statement>();
        let future = new IdList<Statement>();
        let scope: uint32 = 0;
        for (let i: uint32 = 0; i < this.pending.count(); i += 1) {
            while (scope < this.blocks.count() && this.blocks.at(scope) === i) {
                this.blocks.replace(scope, future.count());
                scope += 1;
            }
            const id = this.pending.at(i);
            const row = this.tree.statementAt(id);
            // A place for a later store is not a value the future can capture.
            if (is<Declare>(row) && row.authored && this.prefixStores.lookup(row.variable.name.position, 0) === null) {
                future.append(id);
            } else {
                this.includeWritten(id, prefix);
            }
        }
        while (scope < this.blocks.count()) {
            this.blocks.replace(scope, future.count());
            scope += 1;
        }
        const start = this.tree.block(prefix);
        this.prefix = start;
        this.pending = move(future);
        this.arms.clear();
        this.boundary = null;
    }

    crossValue(this: mut<Frame>, at: Point | null, value: ExpressionId, inPlace: boolean): ExpressionId {
        const cut = this.boundary;
        if (at === null || !is<Point>(cut) || !samePoint(cut, at)) {
            return value;
        }
        const expression = this.tree.expressionAt(value);
        let staged = value;
        if (!inPlace && (!is<Variable>(expression) || this.tree.bindings.at(expression.name).capture !== null)) {
            const name = this.fresh();
            this.statement(new Hold(name, value));
            staged = this.tree.read(name);
        }
        this.cross(at);
        return staged;
    }

    private armTest: ExpressionId | null;
    private armTaken: boolean;
    private armDepth: uint32;
    private armFirst: uint32;

    openArm(this: mut<Frame>, test: ExpressionId, taken: boolean): void {
        this.armTest = test;
        this.armTaken = taken;
        this.armDepth = this.blocks.count() + 1;
        this.armFirst = this.tree.expressions.count();
    }

    immediateArm(test: ExpressionId, taken: boolean, subject: ExpressionId): boolean {
        const depth = this.blocks.count();
        if (depth === 0 || this.tree.expressions.count() !== subject.position + 1) {
            return false;
        }
        const opening = this.armTest;
        if (
            opening !== null &&
            opening.same(test) &&
            taken === this.armTaken &&
            this.armDepth === depth &&
            subject.position === this.armFirst
        ) {
            return true;
        }
        const end = this.pending.count();
        if (end <= this.blocks.at(depth - 1) || subject.position !== this.settled.at(this.settled.count() - 1)) {
            return false;
        }
        const last = this.tree.statementAt(this.pending.at(end - 1));
        return is<Branch>(last) && last.test.same(test) && last.guard && (taken ? last.yes : last.no).count === 0;
    }
    pendingCount(): uint32 {
        return this.pending.count();
    }
    pendingId(position: uint32): uint32 {
        return this.pending.at(position).position;
    }

    private takeError(this: mut<Frame>): ExpressionId | null {
        const count = this.pending.count();
        if (this.blocks.count() === 0 || count <= this.blocks.at(this.blocks.count() - 1)) {
            return null;
        }
        const last = this.tree.statementAt(this.pending.at(count - 1));
        if (!is<ErrorValue>(last)) {
            return null;
        }
        const error = last.value;
        this.pending.truncate(count - 1);
        return error;
    }

    statement(this: mut<Frame>, value: owned<Statement>): void {
        this.armTest = null;
        if (this.boundary !== null) {
            if (is<Finish>(value)) {
                this.prefixExits = true;
            } else if (is<Store>(value)) {
                const name = value.authored;
                if (name !== null) {
                    this.prefixStores.insert(name.position, 0, 1);
                }
            }
        }
        if (is<Return | Finish>(value)) {
            this.leaves = true;
        }
        const depth = this.loops.count();
        if (is<Jump>(value) && (value.target === "break 'outer" || value.target === "break 'step")) {
            const label = value.label;
            const stop = value.target === "break 'outer";
            const direct = this.continues.at(label) === 0;
            const inside = depth !== 0 && this.labelsAtLoop.at(depth - 1) === this.labels;
            const name = this.activeName(label);
            const local = inside && this.loops.at(depth - 1) === label;
            if (direct && local) {
                this.pending.append(this.tree.addStatement(localJump(label, stop), depth));
                return;
            }
            if (stop || direct) {
                this.exits.replace(label, 1);
                if (!stop || name !== null) {
                    let target = stop ? localJump(label, true) : repeatLoop(label);
                    target.name = name;
                    this.pending.append(this.tree.addStatement(target, depth));
                    return;
                }
            } else {
                if (!local || this.continues.at(label) !== 3) {
                    this.continues.replace(label, local ? 2 : 3);
                }
            }
        }
        if (is<Storage>(value)) {
            this.separated.storage(value.variable.name);
        }
        const raised = is<Return>(value) && value.failure && value.value === null ? this.takeError() : null;
        if (raised !== null) {
            this.pending.append(this.tree.addStatement(new Return(raised, false, true), depth));
        } else {
            this.pending.append(this.tree.addStatement(move(value), depth));
        }
        const last = this.settled.count() - 1;
        const written = this.tree.expressions.count();
        this.settled.replace(last, written);
    }
    // A name for the field, which every later use in this block starts at.
    separateField(this: mut<Frame>, root: BindingRef, field: uint32): Id<Binding> {
        const optional = this.optionalSlot(root);
        const saved = optional ? this.separated.reserved(root.position, field) : null;
        const name =
            saved ??
            this.tree.bindings.add(
                new Binding(null, new Temporary("field", primaryWord(fieldRole.names(null))), optional, null),
            );
        if (optional && saved === null) {
            this.tree.markWrite(name);
            const holder = this.name(root);
            const empty = this.expression(new Optional(null));
            const declaration = this.tree.addStatement(new Hold(name, empty), this.loops.count());
            if (!this.separated.reserve(root.position, field, name, holder, declaration)) {
                this.pending.append(declaration);
            }
        }
        this.separated.add(root.position, field, name);
        return name;
    }
    // Whether an expression without a statement of its own can change this local.
    pendingChange(root: BindingRef): boolean {
        const name = this.name(root);
        for (let i = this.settled.at(this.settled.count() - 1); i < this.tree.expressions.count(); i += 1) {
            const row = this.tree.expressions.at(new Id<Expression>(i));
            if (is<Address>(row) && row.mutable && this.reaches(row.place, name)) {
                return true;
            }
        }
        return false;
    }
    private reaches(place: ExpressionId, name: Id<Binding>): boolean {
        let at = place;
        while (true) {
            const row = this.tree.expressions.at(at);
            if (is<Variable>(row)) {
                return row.name.same(name);
            }
            if (is<Field>(row)) {
                at = row.object;
            } else if (is<Element>(row)) {
                at = row.list;
            } else if (is<Load>(row)) {
                at = row.pointer;
            } else {
                return false;
            }
        }
    }
    // Every way through the function passes a call that stands before its first exit.
    recurse(this: mut<Frame>): void {
        if (this.blocks.count() === 1 && !this.leaves) {
            this.callsSelf = true;
        }
    }
    local(this: mut<Frame>, id: BindingRef): ExpressionId {
        const name = this.name(id);
        return this.tree.read(name);
    }
    enterBranch(this: mut<Frame>, inside: boolean): void {
        if (inside) {
            this.separated.divide();
            this.branches += 1;
        }
    }
    leaveBranch(this: mut<Frame>, inside: boolean): void {
        if (inside) {
            this.separated.join();
            this.branches -= 1;
        }
    }
    startValue(this: mut<Frame>, id: BindingRef): void {
        this.starts.insert(id.position, 0, this.branches);
    }
    // The local that this whole store reaches on every path from its declaration, before any read.
    unreadStart(this: mut<Frame>, place: Use): Id<Binding> | null {
        const location: borrow<Location | null> = place.place;
        if (location === null || rowCount(location.path) !== 0) {
            return null;
        }
        const root = location.root;
        if (!is<BindingRef>(root)) {
            return null;
        }
        const depth = this.starts.lookup(root.position, 0);
        if (depth === null || depth !== this.branches) {
            return null;
        }
        const name = this.name(root);
        return this.tree.reads(name) === 0 ? name : null;
    }
    // A value or an ending that read the start after all leaves it as it is.
    replaceStart(this: mut<Frame>, start: Id<Binding> | null, reads: uint32): void {
        if (start !== null && this.tree.reads(start) === reads) {
            this.tree.leaveStart(start);
        }
    }
    openChoice(this: mut<Frame>): void {
        this.choices += 1;
    }
    optionalSlot(id: BindingRef): boolean {
        const binding = this.tree.bindings.at(this.name(id));
        return binding.manual && (binding.local !== null || binding.capture !== null || this.guardedSave(id));
    }
    guardedSave(id: BindingRef): boolean {
        return this.guardedSaves.lookup(id.position, 0) !== null;
    }
    saveOwner(this: mut<Frame>, page: Source, id: BindingRef, value: ExpressionId): void {
        const name = this.name(id);
        if (this.choices === 0) {
            this.statement(new Hold(name, value));
            return;
        }
        const parameter = new Parameter(name, this.type(page, id));
        if (this.tree.bindings.at(name).manual) {
            this.guardedSaves.insert(id.position, 0, 1);
            this.reservations.append(this.tree.addStatement(new Storage(parameter, false), 0));
        } else {
            this.reservations.append(this.tree.addStatement(new Declare(parameter), 0));
        }
        // The declaration is evaluated afresh on each visit to the choice.
        this.pending.append(this.tree.addStatement(new Assign(name, value), 0));
    }
    // The owner that the arm of a choice saves is lent, because the other arm lends its value.
    lendArm(this: mut<Frame>, owner: BindingRef): void {
        this.lentArms.insert(owner.position, 0, 1);
    }
    lentArm(owner: BindingRef): boolean {
        return this.lentArms.lookup(owner.position, 0) !== null;
    }
    // A name that stands before the outermost choice, whose arms give it its value.
    reserve(this: mut<Frame>, parameter: Parameter): void {
        this.reservations.append(this.tree.addStatement(new Declare(parameter), 0));
    }
    closeChoice(this: mut<Frame>): void {
        this.choices -= 1;
        if (this.choices === 0) {
            for (let i: uint32 = 0; i < this.reservations.count(); i += 1) {
                this.pending.append(this.reservations.at(i));
            }
            this.reservations.truncate(0);
        }
    }
    begin(this: mut<Frame>): void {
        this.blocks.append(this.pending.count());
        this.arms.open(this.pending.count());
        this.separated.open();
        this.settled.append(this.tree.expressions.count());
    }
    // The match of a held arm stands only where a second use below the arm needs it.
    private includeWritten(id: Id<Statement>, block: mut<IdList<Statement>>): void {
        const row = this.tree.statementAt(id);
        if (!is<HoldArm>(row) || this.tree.holds.at(row.match).parts.count !== 0) {
            block.append(id);
            if (is<Storage>(row)) {
                this.separated.declarations(row.variable.name, block);
            }
        }
    }

    private written(this: mut<Frame>, start: uint32): IdList<Statement> {
        this.arms.settle(this.tree, start);
        let block = new IdList<Statement>();
        for (let i: uint32 = start; i < this.pending.count(); i += 1) {
            this.includeWritten(this.pending.at(i), block);
        }
        return move(block);
    }
    // A use of a place whose root is a binding, before its address is formed. While a changing loan below an arm lives, a later
    // access below the same arm goes through the match that holds it.
    reachArms(this: mut<Frame>, place: Location, value: ExpressionId | null, loan: PassingMode | null): void {
        const rows = value === null ? null : armRows(this.tree, place, value);
        const changing = loan !== null && loan.mutable();
        const written = rows !== null && writesArm(this.tree, rows.at(rows.count() - 1));
        const access = new ArmAccess(this.pending.count(), value, changing || written);
        const covered = this.arms.reach(this.tree, place, rows, access);
        if (rows === null || !changing) {
            return;
        }
        for (let i: uint32 = covered; i < rows.count(); i += 1) {
            const prefix = armPrefix(place, i);
            if (prefix === null) {
                return;
            }
            const match = this.arms.add(this.tree, move(prefix), this.pending.count());
            const last = this.arms.count() - 1;
            this.arms.enter(this.tree, last, place, rows.at(i), access);
            this.statement(new HoldArm(match));
        }
    }
    reachWhole(this: mut<Frame>, root: BindingRef): void {
        this.arms.reachWhole(root, this.pending.count());
    }
    releaseArms(this: mut<Frame>, from: uint32): void {
        this.arms.release(from, this.pending.count());
    }
    end(this: mut<Frame>): Block {
        const start = this.blocks.pop();
        const block = this.written(start);
        this.arms.close(start);
        this.separated.close();
        this.settled.pop();
        this.pending.truncate(start);
        return this.tree.block(block);
    }
    existingPart(id: BindingRef, index: uint32): Id<Binding> | null {
        const found = this.parts.lookup(id.position, index);
        return found === null ? null : new Id<Binding>(found);
    }
    part(this: mut<Frame>, page: Source, id: BindingRef, index: uint32): Id<Binding> {
        const found = this.existingPart(id, index);
        if (found !== null) {
            return found;
        }
        const root = page.body.binding(id);
        const candidates = fieldNames(page.program, root.type, index, root.names);
        const key = this.tree.bindings.add(new Binding(null, new Temporary("part", null), false, null));
        this.origins.suggest(key, candidates);
        this.parts.insert(id.position, index, key.position);
        return key;
    }
    fresh(this: mut<Frame>): Id<Binding> {
        const id = this.tree.bindings.add(new Binding(null, null, false, null));
        const expression = this.suggestion;
        if (expression !== null) {
            this.origins.add(id, expression);
        }
        return id;
    }
    handler(this: mut<Frame>, index: uint32, error: BindingRef | null): Id<Binding> {
        const found = this.handlers.lookup(index, 0);
        if (found !== null) {
            return new Id<Binding>(found);
        }
        const key = error === null ? this.fresh() : this.name(error);
        this.handlers.insert(index, 0, key.position);
        return key;
    }
    catches(this: mut<Frame>, index: uint32): void {
        this.handlers.insert(index, 1, 1);
    }
    caught(index: uint32): boolean {
        return this.handlers.lookup(index, 1) !== null;
    }
}
