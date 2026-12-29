import { PairIndex } from "@base/identity/pair-index";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { type RuntimeFunction } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { operatorEqual, operatorNotEqual } from "../../tree/operator.js";
import { Binary, Element, type Expression, Reference } from "../../tree/expression.js";
import { FloatLiteral, IntegerLiteral, TextLiteral, TruthLiteral, WideLiteral } from "../../tree/literal.js";
import { Caught, Constant, Evaluate, If, Protect, Raise, type Statement } from "../../tree/statement.js";
import { type ExpressionId, integer, list, nothing, reference, text } from "./expression.js";
import type { Link } from "./link.js";
import { Storage } from "./storage.js";

// How many expressions can be inside each other. A deeper one gets a name.
const highest: uint32 = 100;

// The operation and the part of the source that a failure names.
export class FaultSite implements ImplicitlyCopyable {
    readonly operation: string;
    readonly start: uint32;
    readonly end: uint32;

    constructor(operation: string, start: uint32, end: uint32) {
        this.operation = operation;
        this.start = start;
        this.end = end;
    }
}

// try { … } catch (error) { throw errorFrom(error); }
export function receipt(link: mut<Link>, body: Block): Protect {
    const caught = link.tree.bindings.add(new Binding("error"));
    const thrown = reference(link.tree, caught);
    const error = link.nativeError(thrown);
    let handler = new IdList<Statement>();
    handler.append(link.tree.addStatement(new Raise(error)));
    const block = link.tree.block(handler);
    return new Protect(body, new Caught(caught, block, null));
}

// The statements of one body while it is written, and the expressions that no statement has used yet.
export class Frame {
    link: mut<Link>;
    storage: Storage;
    // Pairs of selector binding and assigned route in this body.
    labels: PairIndex;
    private statements: IdList<Statement>;
    // Where the statements of each open block begin.
    private starts: Uint32Vector;
    // Where the open expressions of each open block begin.
    private bases: Uint32Vector;
    // Results of nested temporaries, in the order of their operations.
    private open: IdList<Expression>;
    // How many expressions are inside each other in each of them, and in what was taken last.
    private heights: Uint32Vector;
    private height: uint32;
    // The highest expression of this body so far.
    tallest: uint32;
    // What the current operation took from the open expressions, and how much of it was read.
    private taken: IdList<Expression>;
    private read: uint32;
    // Whether the last thing written is an open expression and not a statement.
    gave: boolean;
    // The array in which a function returns the key of a loan.
    private keyArray: Id<Binding> | null;
    executor: Id<Binding> | null;

    constructor(link: mut<Link>, slots: uint32) {
        this.link = link;
        this.storage = new Storage(slots);
        this.labels = new PairIndex();
        this.taken = new IdList<Expression>();
        this.read = 0;
        this.statements = new IdList<Statement>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.bases = new Uint32Vector(0xffff_ffff);
        this.open = new IdList<Expression>();
        this.heights = new Uint32Vector(0xffff_ffff);
        this.height = 0;
        this.tallest = 0;
        this.gave = false;
        this.keyArray = null;
        this.executor = null;
    }

    executorValue(this: mut<Frame>): ExpressionId {
        const binding = this.executor;
        if (binding === null) {
            throw new Error("Missing caller executor in a selected body");
        }
        return reference(this.link.tree, binding);
    }

    // Adds an expression that a later operation takes with `take`.
    push(this: mut<Frame>, value: ExpressionId): void {
        this.gave = true;
        if (this.stable(value)) {
            this.add(value, 0);
            return;
        }
        const height = this.height + 1;
        if (height > this.tallest) {
            this.tallest = height;
        }
        if (height <= highest) {
            this.add(value, height);
            return;
        }
        const name = this.keep(value, null);
        this.add(name, 0);
    }

    private add(this: mut<Frame>, value: ExpressionId, height: uint32): void {
        this.open.append(value);
        this.heights.append(height);
    }

    // The current operation builds an arrow, and this is the highest expression in its body.
    contain(this: mut<Frame>, height: uint32): void {
        if (height > this.height) {
            this.height = height;
        }
        if (height > this.tallest) {
            this.tallest = height;
        }
    }

    // An operation takes the last open expressions, and then reads them from left to right with `next`.
    take(this: mut<Frame>, count: uint32): void {
        const start = this.open.count() - count;
        this.taken.clear();
        this.read = 0;
        this.height = 0;
        for (let position = start; position < this.open.count(); position += 1) {
            const value = this.open.at(position);
            this.taken.append(value);
            if (this.heights.at(position) > this.height) {
                this.height = this.heights.at(position);
            }
        }
        this.open.truncate(start);
        this.heights.truncate(start);
        // A block inside a `try` can use names that were given before it.
        if (start >= this.base()) {
            return;
        }
        const last = this.bases.count() - 1;
        this.bases.replace(last, start);
    }

    next(this: mut<Frame>): ExpressionId {
        const value = this.taken.at(this.read);
        this.read += 1;
        return value;
    }

    // Whether the value can be used twice, and later, without a difference.
    stable(value: ExpressionId): boolean {
        const row = this.link.tree.expressions.at(value);
        if (is<Reference>(row)) {
            return this.link.settled(row.binding);
        }
        return (
            is<IntegerLiteral>(row) ||
            is<TextLiteral>(row) ||
            is<TruthLiteral>(row) ||
            is<WideLiteral>(row) ||
            is<FloatLiteral>(row)
        );
    }

    // Whether the value means the same outside of a block that began with so many bindings.
    outlives(value: ExpressionId, bindings: uint32): boolean {
        const row = this.link.tree.expressions.at(value);
        return this.stable(value) && (!is<Reference>(row) || row.binding.position < bindings);
    }

    // Marks a binding that is never assigned again, for example an input that no operation writes.
    settle(this: mut<Frame>, binding: Id<Binding>): void {
        this.link.settle(binding);
    }

    // Every open expression of this block is computed before what comes next.
    flush(this: mut<Frame>): void {
        const start = this.base();
        const count = this.open.count();
        if (count === start) {
            return;
        }
        let named = new IdList<Expression>();
        for (let position = start; position < count; position += 1) {
            const value = this.open.at(position);
            named.append(this.stable(value) ? value : this.name(value, null));
        }
        this.open.truncate(start);
        this.heights.truncate(start);
        for (let position: uint32 = 0; position < named.count(); position += 1) {
            this.add(named.at(position), 0);
        }
    }

    private base(): uint32 {
        return this.bases.count() === 0 ? 0 : this.bases.at(this.bases.count() - 1);
    }

    // The open expressions of this block.
    pending(): uint32 {
        return this.open.count() - this.base();
    }

    pop(this: mut<Frame>): ExpressionId {
        const height = this.heights.pop();
        if (height > this.height) {
            this.height = height;
        }
        return this.open.pop();
    }

    private name(this: mut<Frame>, value: ExpressionId, wanted: string | null): ExpressionId {
        const binding = this.link.tree.bindings.add(new Binding(wanted));
        this.settle(binding);
        this.append(new Constant(binding, value));
        return reference(this.link.tree, binding);
    }

    private append(this: mut<Frame>, statement: Statement): void {
        const id = this.link.tree.addStatement(statement);
        this.statements.append(id);
    }

    statement(this: mut<Frame>, statement: Statement): void {
        this.gave = false;
        this.flush();
        this.append(statement);
    }

    // Computes a value that nothing uses. Reading a name does nothing.
    effect(this: mut<Frame>, value: ExpressionId): void {
        const row = this.link.tree.expressions.at(value);
        if (this.stable(value) || is<Reference>(row)) {
            return;
        }
        if (
            is<Binary>(row) &&
            (row.operator.same(operatorEqual) || row.operator.same(operatorNotEqual)) &&
            (this.stable(row.left) || is<Reference>(this.link.tree.expressions.at(row.left))) &&
            this.stable(row.right)
        ) {
            return;
        }
        this.statement(new Evaluate(value));
    }

    // A statement that is in the tree already.
    include(this: mut<Frame>, statement: Id<Statement>): void {
        this.gave = false;
        this.flush();
        this.statements.append(statement);
    }

    // The value under a name, so that it can be used more than once.
    keep(this: mut<Frame>, value: ExpressionId, wanted: string | null): ExpressionId {
        if (this.stable(value)) {
            return value;
        }
        this.flush();
        return this.name(value, wanted);
    }

    // Statements and open expressions belong to a new block until `leave`.
    enter(this: mut<Frame>): void {
        this.starts.append(this.statements.count());
        this.bases.append(this.open.count());
    }

    leave(this: mut<Frame>): IdList<Statement> {
        if (this.pending() !== 0) {
            throw new Error("The block ends with an unconsumed expression");
        }
        this.bases.pop();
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
            known = this.link.tree.bindings.add(new Binding("keys"));
            this.keyArray = known;
            this.settle(known);
        }
        return reference(this.link.tree, known);
    }

    // The key that the last call returned. The next call replaces it.
    returnedKey(this: mut<Frame>): ExpressionId {
        const keys = this.keys();
        const zero = integer(this.link.tree, 0);
        return this.link.tree.expressions.add(new Element(keys, zero));
    }

    // The statements of a body that is complete.
    finish(this: mut<Frame>): Block {
        if (this.starts.count() !== 0 || this.open.count() !== 0) {
            throw new Error("The body is not complete");
        }
        const keys = this.keyArray;
        if (keys === null) {
            return this.link.tree.block(this.statements);
        }
        let items = new IdList<Expression>();
        items.append(nothing(this.link.tree));
        const cell = list(this.link.tree, items);
        let all = new IdList<Statement>();
        all.append(this.link.tree.addStatement(new Constant(keys, cell)));
        for (let position: uint32 = 0; position < this.statements.count(); position += 1) {
            all.append(this.statements.at(position));
        }
        return this.link.tree.block(all);
    }

    // A failed check cannot return to the next operation, even if the helper is not inlined.
    fault(this: mut<Frame>, test: ExpressionId, failure: RuntimeFunction, site: FaultSite): void {
        this.flush();
        const call = this.failure(failure, site);
        let yes = new IdList<Statement>();
        yes.append(this.link.tree.addStatement(new Evaluate(call)));
        const block = this.link.tree.block(yes);
        this.append(new If(test, block, null));
    }

    private failure(this: mut<Frame>, failure: RuntimeFunction, site: FaultSite): ExpressionId {
        let inputs = new IdList<Expression>();
        this.locate(inputs, site);
        return this.link.invoke(failure, inputs);
    }

    // Adds what a runtime function needs to report a failure: operation, site, start, end.
    locate(this: mut<Frame>, inputs: mut<IdList<Expression>>, site: FaultSite): void {
        const module = this.link.site();
        inputs.append(text(this.link.tree, site.operation));
        inputs.append(reference(this.link.tree, module));
        inputs.append(integer(this.link.tree, site.start));
        inputs.append(integer(this.link.tree, site.end));
    }
}
