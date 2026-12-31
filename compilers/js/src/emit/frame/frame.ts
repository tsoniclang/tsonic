import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Error, is, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "@platform/core";
import { type RuntimeFunction } from "../../runtime/catalog.js";
import type { Expression as SelectedExpression } from "@program/targets/control/bodies";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Assign, Element, type Expression, Reference } from "../../tree/expression.js";
import {
    Variable,
    Caught,
    Constant,
    Evaluate,
    If,
    Protect,
    Raise,
    type Statement,
    Finalized,
} from "../../tree/statement.js";
import { type ExpressionId, integer, list, nothing, reference, text } from "./expression.js";
import { annotate as attach, type Link } from "./link.js";
import { afterNote, beforeNote } from "../../tree/mark.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import type { Emission } from "@program/targets/control/bodies";
import type { Guard } from "@program/targets/control/events";
import { TruthLiteral } from "../../tree/literal.js";
import type { Program, SourceSite } from "@program/rows/program";
import { type Homes, fromOrigin } from "./bindings.js";
import type { TypeId } from "@types/rows/type-rows";

export class FaultSite implements ImplicitlyCopyable {
    readonly operation: string;
    readonly site: SourceSite;

    constructor(operation: string, site: SourceSite) {
        this.operation = operation;
        this.site = site;
    }
}

// try { … } catch (error) { throw errorFrom(error); }
export function receipt(link: mut<Link>, body: Block): Protect {
    const caught = link.tree.bindings.add(new Binding("error", 1));
    const thrown = reference(link.tree, caught);
    const error = link.nativeError(thrown);
    let handler = new IdList<Statement>();
    handler.append(link.tree.addStatement(new Raise(error)));
    const block = link.tree.block(handler);
    return new Protect(body, new Caught(caught, block, null));
}

// A flag of the cleanup. It is declared at the start of the body if the body uses it.
export class LiveFlag {
    readonly id: Id<Binding>;
    readonly initial: boolean | null;
    used: boolean;

    constructor(id: Id<Binding>, initial: boolean | null) {
        this.id = id;
        this.initial = initial;
        this.used = false;
    }
}

// Each selected body owns one set of homes and one cleanup projection.
export class Frame {
    link: mut<Link>;
    homes: Homes;
    emission: Emission;
    active: StatementRef | null;
    storing: StatementRef | null;
    // The declaration whose initial value is written now.
    declaring: StatementRef | null;
    // The local that a following declaration gives to an unnamed part of a decomposition.
    partNames: PairIndex;
    prefix: Id<Binding> | null;
    prefixType: TypeId | null;
    handlers: Uint32Vector;
    finalizerDepth: PairIndex;
    bypasses: PairIndex;
    closing: Id<Binding> | null;
    selectors: PairIndex;
    limits: Uint32Vector;
    labels: PairIndex;
    // Loops with the step in the header.
    steps: PairIndex;
    // Uses that a consumer takes whole: one, or two if it also takes the original of a copy.
    direct: PairIndex;
    // The wide result of an operation before its reduction, by the reduced expression.
    exact: PairIndex;
    // A local that the next store declares.
    unset: BindingRef | null;
    // The row in flags by scope and number of a guard.
    private guards: PairIndex;
    private flags: List<LiveFlag>;
    samples: List<PairIndex>;
    depth: uint32;
    private marks: Uint32Vector;
    private statements: IdList<Statement>;
    private starts: Uint32Vector;
    private pending: IdList<Binding>;
    armDepth: uint32;
    private armSlots: IdList<Binding>;
    private keyArray: Id<Binding> | null;
    executor: Id<Binding> | null;
    outputKey: Id<Binding> | null;

    constructor(link: mut<Link>, homes: owned<Homes>, limits: owned<Uint32Vector>, emission: owned<Emission>) {
        const creation = link.creation();
        const depth: uint32 = creation === null ? 0 : creation.depth;
        this.link = link;
        this.homes = move(homes);
        this.emission = move(emission);
        this.active = null;
        this.storing = null;
        this.declaring = null;
        this.partNames = new PairIndex();
        this.prefix = null;
        this.prefixType = null;
        this.handlers = new Uint32Vector(0xffff_ffff);
        this.finalizerDepth = new PairIndex();
        this.bypasses = new PairIndex();
        this.closing = null;
        this.selectors = new PairIndex();
        this.limits = move(limits);
        this.labels = new PairIndex();
        this.steps = new PairIndex();
        this.direct = new PairIndex();
        this.exact = new PairIndex();
        this.unset = null;
        this.guards = new PairIndex();
        this.flags = createList<LiveFlag>();
        this.samples = createList<PairIndex>();
        this.depth = depth;
        this.marks = new Uint32Vector(0xffff_ffff);
        this.statements = new IdList<Statement>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.pending = new IdList<Binding>();
        this.armDepth = 0;
        this.armSlots = new IdList<Binding>();
        this.keyArray = null;
        this.executor = null;
        this.outputKey = null;
    }

    selector(this: mut<Frame>, body: StatementRef): Id<Binding> {
        const found = this.selectors.lookup(body.position, 0);
        if (found !== null) {
            return new Id<Binding>(found);
        }
        const binding = this.link.tree.bindings.add(new Binding("pending", 1));
        this.selectors.insert(body.position, 0, binding.position);
        this.pending.append(binding);
        return binding;
    }

    guard(this: mut<Frame>, guard: Guard, initial: boolean | null): void {
        const id = this.link.tree.bindings.add(new Binding("live", 1));
        this.guards.insert(guard.scope.position, guard.position, rowCount(this.flags));
        appendRow(this.flags, new LiveFlag(id, initial));
    }

    flag(this: mut<Frame>, guard: Guard): Id<Binding> {
        const position = this.guards.lookup(guard.scope.position, guard.position);
        if (position === null) {
            throw new Error("Missing native lifetime guard");
        }
        let row: mut<LiveFlag> = editRow(this.flags, position);
        row.used = true;
        return row.id;
    }

    start(): uint32 {
        return this.statements.count();
    }

    annotate(this: mut<Frame>, program: Program, site: SourceSite, start: uint32): void {
        const end = this.statements.count();
        if (end > start && rowCount(program.comments(site).items) !== 0) {
            attach(this.link.tree, program, site, beforeNote, this.statements.at(start).position);
            attach(this.link.tree, program, site, afterNote, this.statements.at(end - 1).position);
        }
    }

    enterLevel(this: mut<Frame>, site: SourceSite): void {
        this.marks.append(this.link.tree.current);
        this.depth += 1;
        if (this.depth > 384) {
            this.link.limit("JavaScript nesting exceeds 384 levels", site);
        }
    }

    leaveLevel(this: mut<Frame>): void {
        this.depth -= 1;
        const mark = this.marks.pop();
        this.link.tree.from(mark);
    }

    executorValue(this: mut<Frame>): ExpressionId {
        const binding = this.executor;
        if (binding === null) {
            throw new Error("Missing caller executor in a selected body");
        }
        return reference(this.link.tree, binding);
    }

    name(this: mut<Frame>, value: ExpressionId, wanted: string): ExpressionId {
        if (this.link.tree.isName(value)) {
            const row = this.link.tree.expressions.at(value);
            if (is<Reference>(row)) {
                const stem = this.link.tree.bindings.at(row.binding).wanted;
                return this.store(value, new Binding(stem, 2));
            }
        }
        return this.store(value, new Binding(wanted, 1));
    }

    saved(this: mut<Frame>, value: ExpressionId, origin: SelectedExpression): ExpressionId {
        if (this.link.tree.repeatable(value)) {
            return value;
        }
        const named = fromOrigin(this.link, null, origin.names);
        return this.store(value, named);
    }

    private store(this: mut<Frame>, value: ExpressionId, saved: Binding): ExpressionId {
        const binding = this.link.tree.bindings.add(saved);
        this.link.tree.settle(binding);
        this.append(new Constant(binding, value));
        return reference(this.link.tree, binding);
    }

    private append(this: mut<Frame>, statement: Statement): void {
        const id = this.link.tree.addStatement(statement);
        this.statements.append(id);
    }

    statement(this: mut<Frame>, statement: Statement): void {
        this.append(statement);
    }

    // Computes a value that nothing uses. Reading a name does nothing.
    effect(this: mut<Frame>, value: ExpressionId): void {
        if (this.link.tree.inert(value)) {
            return;
        }
        this.statement(new Evaluate(value));
    }

    // A statement that is in the tree already.
    include(this: mut<Frame>, statement: Id<Statement>): void {
        this.statements.append(statement);
    }

    // The value under a name, so that it can be used more than once.
    keep(this: mut<Frame>, value: ExpressionId, wanted: string): ExpressionId {
        if (this.link.tree.repeatable(value)) {
            return value;
        }
        return this.name(value, wanted);
    }

    // A block without a statement cannot fail, so its finalizer simply follows it.
    finalize(this: mut<Frame>, body: Block, finalizer: Block): void {
        if (body.count !== 0) {
            this.append(new Protect(body, new Finalized(finalizer)));
            return;
        }
        for (let i: uint32 = 0; i < finalizer.count; i += 1) {
            const item = this.link.tree.identity(finalizer, i);
            this.include(item);
        }
    }

    enter(this: mut<Frame>): void {
        this.starts.append(this.statements.count());
    }

    leave(this: mut<Frame>): IdList<Statement> {
        const start = this.starts.pop();
        let inside = new IdList<Statement>();
        for (let position = start; position < this.statements.count(); position += 1) {
            inside.append(this.statements.at(position));
        }
        this.statements.truncate(start);
        return move(inside);
    }

    // The array for a call that returns a loan with a passed key.
    keys(this: mut<Frame>): ExpressionId {
        let known = this.keyArray;
        if (known === null) {
            known = this.link.tree.bindings.add(new Binding("keys", 1));
            this.keyArray = known;
            this.link.tree.settle(known);
        }
        return reference(this.link.tree, known);
    }

    // The key that the last call returned. The next call replaces it.
    returnedKey(this: mut<Frame>): ExpressionId {
        const keys = this.keys();
        const zero = integer(this.link.tree, 0);
        return this.link.tree.addExpression(new Element(keys, zero));
    }

    enterArm(this: mut<Frame>): void {
        this.armDepth += 1;
        this.enter();
    }

    leaveArm(this: mut<Frame>): IdList<Statement> {
        const inside = this.leave();
        this.armDepth -= 1;
        if (this.armDepth === 0) {
            for (let i: uint32 = 0; i < this.armSlots.count(); i += 1) {
                const name = this.armSlots.at(i);
                this.statement(new Variable(name, null));
            }
            this.armSlots.clear();
        }
        return move(inside);
    }

    setSlot(this: mut<Frame>, binding: Id<Binding>, value: ExpressionId, throughExit: boolean): void {
        const target = reference(this.link.tree, binding);
        const write = this.link.tree.addExpression(new Assign(target, value));
        this.effect(write);
        if (!throughExit) {
            this.armSlots.append(binding);
            return;
        }
        // A nested exit and an outer exit can fill the same pending home.
        for (let i: uint32 = 0; i < this.pending.count(); i += 1) {
            if (this.pending.at(i).same(binding)) {
                return;
            }
        }
        this.pending.append(binding);
    }

    // The statements of a body that is complete.
    finish(this: mut<Frame>): Block {
        if (
            this.starts.count() !== 0 ||
            this.marks.count() !== 0 ||
            this.armDepth !== 0 ||
            this.armSlots.count() !== 0
        ) {
            throw new Error("The body is not complete");
        }
        const keys = this.keyArray;
        if (keys === null && this.pending.count() === 0 && rowCount(this.flags) === 0) {
            return this.link.tree.block(this.statements);
        }
        let all = new IdList<Statement>();
        for (let i: uint32 = 0; i < rowCount(this.flags); i += 1) {
            const row = rowAt(this.flags, i);
            if (row.used) {
                const initial = row.initial;
                const value = initial === null ? null : this.link.tree.addExpression(new TruthLiteral(initial));
                all.append(this.link.tree.addStatement(new Variable(row.id, value)));
            }
        }
        if (keys !== null) {
            let items = new IdList<Expression>();
            items.append(nothing(this.link.tree));
            const cell = list(this.link.tree, items);
            all.append(this.link.tree.addStatement(new Constant(keys, cell)));
        }
        for (let i: uint32 = 0; i < this.pending.count(); i += 1) {
            const binding = this.pending.at(i);
            all.append(this.link.tree.addStatement(new Variable(binding, null)));
        }
        for (let position: uint32 = 0; position < this.statements.count(); position += 1) {
            all.append(this.statements.at(position));
        }
        return this.link.tree.block(all);
    }

    // A failed check cannot return to the next operation, even if the helper is not inlined.
    fault(this: mut<Frame>, test: ExpressionId, failure: RuntimeFunction, site: FaultSite): void {
        const call = this.failure(failure, site);
        let yes = new IdList<Statement>();
        yes.append(this.link.tree.addStatement(new Evaluate(call)));
        const block = this.link.tree.block(yes);
        const id = this.link.tree.addStatement(new If(test, block, null));
        this.link.tree.check(id);
        this.include(id);
    }

    private failure(this: mut<Frame>, failure: RuntimeFunction, site: FaultSite): ExpressionId {
        let inputs = new IdList<Expression>();
        this.locate(inputs, site);
        return this.link.invoke(failure, inputs);
    }

    // Adds what a runtime function needs to report a failure: operation, site, start, end.
    locate(this: mut<Frame>, inputs: mut<IdList<Expression>>, site: FaultSite): void {
        const module = this.link.site(site.site);
        inputs.append(text(this.link.tree, site.operation));
        inputs.append(reference(this.link.tree, module));
        inputs.append(integer(this.link.tree, site.site.start));
        inputs.append(integer(this.link.tree, site.site.end));
    }
}
