import type { InstanceId } from "@core/storage/key";
import { Closed } from "../frame/closed.js";
import { Binding } from "../../tree/binding.js";
import { Routine } from "../../tree/routine.js";
import type { Id } from "@base/identity/id";
import { carrierBlock } from "@types/rows/carrier";
import { machineFree, runtimeAbandon, runtimeReturnIterator } from "../../runtime/catalog.js";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { libraryAsyncSequence, librarySequence, libraryTask } from "@names/declarations/standard";
import { Cleanup, FieldPart } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type uint32, Error, is, move, type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { ObjectShape, ResourceShape } from "../../layout/model/shape.js";
import { Arrow, type Expression } from "../../tree/expression.js";
import { Finalized, Protect, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId, invoke, member, nothing, reference, returning } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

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
    return ending(link, types, type, value, callee);
}

// The end of an environment that a repeatable body leaves after a consuming call. The type itself has no planned end.
export function environmentEnd(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId): ExpressionId {
    const own = link.release(type);
    const callee = reference(link.tree, own);
    return ending(link, types, type, value, callee);
}

function ending(link: mut<Link>, types: Closed, type: TypeId, value: ExpressionId, callee: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    if (types.layout.selection.facts.needsExecutorRelease(type)) {
        executorInput(link, types, inputs);
    }
    return invoke(link.tree, callee, inputs);
}

// List operations and promise callbacks supply only the value.
export function endAction(link: mut<Link>, types: Closed, type: TypeId): ExpressionId {
    if (!types.layout.releasing.has(type) || !types.layout.selection.facts.needsExecutorRelease(type)) {
        return releaser(link, types.program, types.layout, type);
    }
    const binding = link.tree.bindings.add(new Binding("item", 1));
    let parameters = new IdList<Binding>();
    parameters.append(binding);
    const value = reference(link.tree, binding);
    const call = endCall(link, types, type, value);
    const body = returning(link.tree, call);
    const routine = new Routine(link.tree.bindings.run(parameters), body);
    return link.tree.addExpression(new Arrow(routine, false, false));
}

export function released(link: mut<Link>, types: Closed, start: TypeId, input: ExpressionId): ExpressionId {
    let type = start;
    let value = input;
    while (types.layout.releasing.group(type) === null) {
        const object = types.layout.shapes.at(type);
        if (!is<ObjectShape>(object)) {
            break;
        }
        const plan = types.program.cleanup(type);
        if (!is<Cleanup>(plan) || plan.hook !== null) {
            break;
        }
        let field: FieldPart | null = null;
        for (let i: uint32 = 0; i < plan.parts.count; i += 1) {
            const part = types.program.part(types.program.at(plan.parts, i));
            if (!is<FieldPart>(part)) {
                return endCall(link, types, type, value);
            }
            if (types.layout.releasing.has(part.type)) {
                if (field !== null) {
                    return endCall(link, types, type, value);
                }
                field = part;
            }
        }
        if (field === null) {
            break;
        }
        const selected = types.program.field(types.program.at(object.fields, field.position));
        value = member(link.tree, value, selected.name);
        type = field.type;
    }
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
    const cleanup = types.program.cleanup(type);
    if (is<Cleanup>(cleanup)) {
        const hook = cleanup.hook;
        if (hook !== null && types.layout.classes.method(hook.position)) {
            let parts = false;
            for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
                const part = types.program.part(types.program.at(cleanup.parts, i));
                if (!is<FieldPart>(part) || types.layout.releasing.has(part.type)) {
                    parts = true;
                    break;
                }
            }
            if (!parts) {
                return hookMethod(link, types, hook, value);
            }
        }
    }
    return endCall(link, types, type, value);
}

// The function that releases a value of the type, or `null`.
export function releaser(link: mut<Link>, program: Program, layout: Layout, type: TypeId): ExpressionId {
    if (!layout.releasing.has(type)) {
        return nothing(link.tree);
    }
    const carrier = program.types.carrier(type);
    const own = carrier !== null && carrierBlock.same(carrier.kind) ? link.runtime(machineFree) : link.release(type);
    return reference(link.tree, own);
}

export function hookMethod(link: mut<Link>, types: Closed, hook: InstanceId, value: ExpressionId): ExpressionId {
    const name = types.layout.classes.name(hook);
    const callee = member(link.tree, value, name);
    let inputs = new IdList<Expression>();
    if (types.layout.selection.facts.needsExecutor(types.layout.selection.facts.bodies.instance(hook))) {
        executorInput(link, types, inputs);
    }
    return invoke(link.tree, callee, inputs);
}
