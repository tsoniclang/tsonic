import { PairIndex } from "@base/identity/pair-index";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { type RuntimeFunction } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { operatorEqual, operatorNotEqual } from "../../tree/operator.js";
import { Binary, Element, type Expression, Reference } from "../../tree/expression.js";
import {
    type Keyword,
    FloatLiteral,
    IntegerLiteral,
    TextLiteral,
    TruthLiteral,
    WideLiteral,
} from "../../tree/literal.js";
import { Caught, Constant, Evaluate, If, Protect, Raise, type Statement } from "../../tree/statement.js";
import { type ExpressionId, integer, list, nothing, reference, text } from "./expression.js";
import type { Link } from "./link.js";
import { createList, type List } from "@platform/list";
import type { Point } from "@core/bodies/structure";
import { Context, type Waiting } from "@program/targets/control/events";
import type { SourceSite } from "@program/rows/program";
import type { Homes } from "./bindings.js";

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
    const caught = link.tree.bindings.add(new Binding("error"));
    const thrown = reference(link.tree, caught);
    const error = link.nativeError(thrown);
    let handler = new IdList<Statement>();
    handler.append(link.tree.addStatement(new Raise(error)));
    const block = link.tree.block(handler);
    return new Protect(body, new Caught(caught, block, null));
}

// Each selected body owns one set of homes and one cleanup projection.
export class Frame {
    link: mut<Link>;
    readonly homes: Homes;
    context: Context;
    labels: PairIndex;
    guards: PairIndex;
    samples: List<PairIndex>;
    depth: uint32;
    private marks: Uint32Vector;
    private statements: IdList<Statement>;
    private starts: Uint32Vector;
    private keyArray: Id<Binding> | null;
    executor: Id<Binding> | null;
    outputKey: Id<Binding> | null;

    constructor(link: mut<Link>, homes: owned<Homes>) {
        const creation = link.creation();
        const depth: uint32 = creation === null ? 0 : creation.depth;
        this.link = link;
        this.homes = move(homes);
        this.context = new Context(createList<Waiting>(), createList<Point>());
        this.labels = new PairIndex();
        this.guards = new PairIndex();
        this.samples = createList<PairIndex>();
        this.depth = depth;
        this.marks = new Uint32Vector(0xffff_ffff);
        this.statements = new IdList<Statement>();
        this.starts = new Uint32Vector(0xffff_ffff);
        this.keyArray = null;
        this.executor = null;
        this.outputKey = null;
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

    // Whether the value can be used twice, and later, without a difference.
    stable(value: ExpressionId): boolean {
        if (this.link.tree.expressions.reserved(value)) {
            return false;
        }
        const row = this.link.tree.expressions.at(value);
        if (is<Reference>(row)) {
            return this.link.settled(row.binding);
        }
        return (
            is<Keyword>(row) ||
            is<IntegerLiteral>(row) ||
            is<TextLiteral>(row) ||
            is<TruthLiteral>(row) ||
            is<WideLiteral>(row) ||
            is<FloatLiteral>(row)
        );
    }

    private name(this: mut<Frame>, value: ExpressionId, wanted: string | null): ExpressionId {
        const binding = this.link.tree.bindings.add(new Binding(wanted));
        this.link.settle(binding);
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
        if (this.link.tree.expressions.reserved(value)) {
            return;
        }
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
        this.statements.append(statement);
    }

    // The value under a name, so that it can be used more than once.
    keep(this: mut<Frame>, value: ExpressionId, wanted: string | null): ExpressionId {
        if (this.stable(value)) {
            return value;
        }
        return this.name(value, wanted);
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
            known = this.link.tree.bindings.add(new Binding("keys"));
            this.keyArray = known;
            this.link.settle(known);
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
        if (this.starts.count() !== 0 || this.marks.count() !== 0) {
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
        const module = this.link.site(site.site);
        inputs.append(text(this.link.tree, site.operation));
        inputs.append(reference(this.link.tree, module));
        inputs.append(integer(this.link.tree, site.site.start));
        inputs.append(integer(this.link.tree, site.site.end));
    }
}
