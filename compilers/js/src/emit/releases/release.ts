import { Closed } from "../frame/closed.js";
import { Binding } from "../../tree/binding.js";
import { Routine } from "../../tree/routine.js";
import type { Id } from "@base/identity/id";
import { runtimeAbandon, runtimeReturnIterator } from "../../runtime/catalog.js";
import { Unary } from "../../tree/expression.js";
import { operatorAwait } from "../../tree/operator.js";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { isLocal } from "@core/storage/slot";
import { ByFlag, type Release } from "@core/bodies/release";
import { libraryAsyncSequence, librarySequence, libraryTask } from "@names/declarations/standard";
import { Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Error, is, move, type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { wholeSlot } from "@core/bodies/fillers";
import { ArrayShape, ResourceShape } from "../../layout/model/shape.js";
import { Arrow, Element, type Expression, Reference } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Evaluate, Finalized, Group, Protect, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId, integer, invoke, member, nothing, reference, returning } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { placeValue } from "../values/place.js";
import type { Source } from "../frame/source.js";

// Statements of which some can throw. The others run in any case.
export class Chain {
    private statements: IdList<Statement>;
    private throwing: Uint32Vector;

    constructor() {
        this.statements = new IdList<Statement>();
        this.throwing = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Chain>, tree: mut<Tree>, statement: Statement, throws: boolean): void {
        this.include(tree.addStatement(statement), throws);
    }

    include(this: mut<Chain>, statement: Id<Statement>, throws: boolean): void {
        this.statements.append(statement);
        this.throwing.append(throws ? 1 : 0);
    }

    finish(tree: mut<Tree>): IdList<Statement> {
        let rest = new IdList<Statement>();
        // The statements after the last one that can throw, in reverse order.
        for (let position = this.statements.count(); position > 0; position -= 1) {
            const next = this.statements.at(position - 1);
            if (this.throwing.at(position - 1) !== 0 && rest.count() !== 0) {
                rest.reverse();
                const after = tree.block(rest);
                let one = new IdList<Statement>();
                one.append(next);
                const body = tree.block(one);
                rest.clear();
                rest.append(tree.addStatement(new Protect(body, new Finalized(after))));
            } else {
                rest.append(next);
            }
        }
        rest.reverse();
        return move(rest);
    }
}

export function cleanupOf(program: Program, type: TypeId): Cleanup {
    const cleanup = program.cleanup(type);
    if (!is<Cleanup>(cleanup)) {
        throw new Error("A release of a type without a cleanup");
    }
    return cleanup;
}

export function method(tree: mut<Tree>, value: ExpressionId, name: string): ExpressionId {
    const callee = member(tree, value, name);
    return invoke(tree, callee, new IdList<Expression>());
}

// The same hidden argument follows the value on every selected end.
export function executorInput(link: mut<Link>, types: Closed, inputs: mut<IdList<Expression>>): void {
    const binding = types.executor;
    if (binding === null) {
        throw new Error("A selected end has no caller executor");
    }
    inputs.append(reference(link.tree, binding));
}

function endCall(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId): ExpressionId {
    const callee = releaser(link, types.program, types.layout, type);
    let inputs = new IdList<Expression>();
    inputs.append(value);
    if (types.layout.selection.needsExecutorRelease(type)) {
        executorInput(link, types, inputs);
    }
    return invoke(link.tree, callee, inputs);
}

// List operations and promise callbacks supply only the value.
export function endAction(link: mut<Link>, types: Closed, type: TypeId): ExpressionId {
    if (!types.layout.releasing.has(type) || !types.layout.selection.needsExecutorRelease(type)) {
        return releaser(link, types.program, types.layout, type);
    }
    const binding = link.tree.bindings.add(new Binding("item"));
    let parameters = new IdList<Binding>();
    parameters.append(binding);
    const value = reference(link.tree, binding);
    const call = endCall(link, types, type, value);
    const body = returning(link.tree, call);
    const routine = new Routine(link.tree.bindings.run(parameters), body);
    return link.tree.expressions.add(new Arrow(routine, false, false));
}

export function released(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId): ExpressionId {
    const shape = types.layout.shapes.at(type);
    if (is<ResourceShape>(shape)) {
        if (shape.library.same(librarySequence)) {
            return method(link.tree, value, "return");
        }
        if (shape.library.same(libraryAsyncSequence)) {
            return link.invoke1(runtimeReturnIterator, value);
        }
        if (shape.library.same(libraryTask)) {
            const result = types.program.types.argument(type, 0);
            let inputs = new IdList<Expression>();
            inputs.append(value);
            inputs.append(endAction(link, types, result));
            return link.invoke(runtimeAbandon, inputs);
        }
    }
    return endCall(link, types, type, value);
}

// The function that releases a value of the type, or `null`.
export function releaser(link: mut<Link>, program: Program, layout: Layout, type: TypeId): ExpressionId {
    if (!layout.releasing.has(type)) {
        return nothing(link.tree);
    }
    const own = link.release(type);
    return reference(link.tree, own);
}

// Changes and guards belong to the action. The call itself only needs the place.
export function release(frame: mut<Frame>, source: Source, step: Release, fails: boolean, closing: boolean): Statement {
    if (!fails) {
        const direct = endArray(frame, source, step);
        if (direct !== null) {
            return direct;
        }
    }
    const value = placeValue(frame, source, step.place);
    const shape = source.layout.shapes.at(step.type);
    let call: ExpressionId;
    if (!closing && source.form.waits && is<ResourceShape>(shape) && shape.library.same(libraryAsyncSequence)) {
        let inputs = new IdList<Expression>();
        inputs.append(value);
        inputs.append(frame.link.tree.expressions.add(new TruthLiteral(true)));
        const end = frame.link.invoke(runtimeReturnIterator, inputs);
        call = frame.link.tree.expressions.add(new Unary(operatorAwait, end));
    } else {
        call = released(frame.link, new Closed(source.program, source.layout, frame.executor), step.type, value);
    }
    return new Evaluate(call);
}

// This unconditional exit ends the whole local. No later release can reach the same array.
function endArray(frame: mut<Frame>, source: Source, step: Release): Statement | null {
    const shape = source.layout.shapes.at(step.type);
    if (!is<ArrayShape>(shape) || shape.length === 0 || shape.length > 8 || is<ByFlag>(step.when)) {
        return null;
    }
    const slot = wholeSlot(source.code.body, step.place);
    if (slot === null || !isLocal(source.slot(slot)) || !source.slot(slot).content.owned()) {
        return null;
    }
    if (source.addressed(slot) || source.lent(slot) || source.boxed(slot) || source.iterator(step.place)) {
        return null;
    }
    if (source.layout.releasing.throws(shape.element)) {
        return null;
    }
    const value = frame.storage.home(slot);
    if (!is<Reference>(frame.link.tree.expressions.at(value))) {
        return null;
    }
    let calls = new IdList<Statement>();
    for (let count = shape.length; count > 0; count -= 1) {
        const index = integer(frame.link.tree, count - 1);
        const item = frame.link.tree.expressions.add(new Element(value, index));
        const call = released(
            frame.link,
            new Closed(source.program, source.layout, frame.executor),
            shape.element,
            item,
        );
        calls.append(frame.link.tree.addStatement(new Evaluate(call)));
    }
    return new Group(null, frame.link.tree.block(calls));
}
