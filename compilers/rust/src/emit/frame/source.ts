import { ClassType, type TypeId } from "@types/rows/type-rows";
import { Field, SharedField, Projection, Read } from "@core/bodies/expressions";
import { Declare, type StatementKind } from "@core/bodies/statements";
import type { Use, Suspension, ItemDelivery } from "@program/targets/control/events";
import { type PublishedExpression, Callable, Declared, type Target } from "@program/targets/control/bodies";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import { type InstanceId, type InstanceKey, OverloadKey, RequirementKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { readRecord } from "../../layout/union.js";
import type { Layout } from "../../layout/layout.js";
import type { Cleanup, EndValue } from "@program/targets/control/cleanup";
import { Error, type borrow, is, move, type owned, type uint32 } from "@platform/core";
import { Host, Task, type Domain, type SelectedBody, type Signature } from "@program/targets/control/bodies";

export function directRoutine(page: Source, target: Target): InstanceId | null {
    if (is<Id<InstanceKey>>(target)) {
        return target;
    }
    if (is<Declared>(target)) {
        const key = target.key;
        if (!is<RequirementKey | OverloadKey>(key)) {
            if (key.made()) {
                const owner = key.owner;
                if (owner === null) {
                    throw new Error("A declared clone has no owner");
                }
                const shape = page.program.types.at(owner).shape;
                if (!is<ClassType>(shape)) {
                    return null;
                }
                const method = page.program.cloneMethod(shape.declaration);
                if (method === null) {
                    return null;
                }
                const operator = page.layout.families.requirements.functionBody(method);
                if (operator === null) {
                    throw new Error("Missing selected clone method of a declared class");
                }
                return operator;
            }
            return page.layout.families.requirements.functionBody(key.declaration());
        }
    }
    return null;
}

export function sourceSignature(target: Target): boolean {
    if (is<Declared>(target)) {
        const key = target.key;
        return is<RequirementKey | OverloadKey>(key) || !key.made();
    }
    return is<Callable>(target);
}

export function selectedBody(layout: Layout, number: uint32, domain: Domain): borrow<SelectedBody, layout> {
    if (is<Host>(domain)) {
        const id = layout.selection.facts.bodies.identity(number);
        return layout.families.written.body(id);
    }
    return layout.selection.body(number, domain);
}

function borrowedInput(program: Program, layout: Layout, body: SelectedBody, id: BindingRef): boolean {
    const input = body.binding(id);
    return (
        !input.mode.owned() &&
        (layout.pointer(input.type, input.mode) || layout.viewAddress(input.type) || layout.lifetime(input.type))
    );
}

export function callerLoan(program: Program, layout: Layout, body: SelectedBody): boolean {
    const signature: borrow<Signature> = body.signature;
    const receiver = signature.receiver;
    if (receiver !== null && borrowedInput(program, layout, body, receiver)) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        if (borrowedInput(program, layout, body, rowAt(signature.parameters, i))) {
            return true;
        }
    }
    const id = body.id;
    if (rowCount(signature.captures) === 0 || is<Id<InstanceKey>>(id)) {
        return false;
    }
    if (!program.callableOnce(program.closure(id).type)) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
        if (borrowedInput(program, layout, body, rowAt(signature.captures, i))) {
            return true;
        }
    }
    return false;
}

export class Source {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly body: borrow<SelectedBody, body>;
    readonly cleanup: Cleanup;
    expressionStorage(id: ExpressionRef): TypeId {
        const type = this.body.expression(id).type;
        if (!this.program.types.at(type).open) {
            return type;
        }
        const local = this.layout.families.written.expression(this.body.id, id);
        if (local === null) {
            throw new Error("Missing expression storage for a written projection");
        }
        return this.layout.selection.body(this.body.number, this.body.domain).expression(local).type;
    }

    unionStorage(id: ExpressionRef, type: TypeId): TypeId {
        if (!this.program.types.open(type)) {
            return type;
        }
        const node: borrow<PublishedExpression> = this.body.expression(id).kind;
        return is<Read>(node) && is<BindingRef>(node.root)
            ? this.bindingStorage(node.root)
            : this.expressionStorage(id);
    }

    armImage(storage: TypeId, type: TypeId, member: TypeId): TypeId {
        if (type.same(storage)) {
            return member;
        }
        const image = this.layout.families.source.arm(storage, type, member);
        if (image === null) {
            throw new Error("Missing storage image of a tagged union arm");
        }
        return image;
    }

    needsEnd(end: EndValue): boolean {
        const root = end.value.root;
        if (is<BindingRef>(root) && rowCount(end.value.path) === 0) {
            const action = this.layout.families.bindingEnd(this.body, root);
            return action.needed || action.fails;
        }
        if (this.program.types.open(end.type)) {
            return this.layout.families.elementOperation(this.body, end.type) !== 0;
        }
        return this.layout.ends(end.type) || this.layout.releasing.throws(end.type);
    }

    bindingStorage(id: BindingRef): TypeId {
        return this.layout.families.bindingStorage(this.body, id);
    }

    resultStorage(type: TypeId): TypeId {
        if (!this.program.types.open(type)) {
            return type;
        }
        const output = this.layout.selection.body(this.body.number, this.body.domain).signature.result.type;
        return is<Task>(this.body.form) ? this.program.types.argument(output, 0) : output;
    }

    wholeResult(): boolean {
        const routine = this.body.id;
        const result = this.body.signature.result;
        return is<Id<InstanceKey>>(routine) && result.mode.read() && this.layout.wholeResult(routine, result.type);
    }

    optionalResult(): boolean {
        const routine = this.body.id;
        return is<Id<InstanceKey>>(routine) && this.layout.optionalReference(routine);
    }

    fieldView(kind: Projection<Use>): boolean | null {
        if (is<Field>(kind.part)) {
            const storage = this.expressionStorage(kind.base.expression);
            if (readRecord(this.program, this.layout.families.source, storage)) {
                const source = this.layout.families.source.record(storage);
                if (
                    source !== null &&
                    this.program.types.open(this.program.types.argument(source.pattern, kind.part.position))
                ) {
                    return false;
                }
            }
            const fields = this.program.fieldsOf(storage);
            if (fields !== null) {
                return this.program.field(this.program.at(fields, kind.part.position)).content.read();
            }
        }
        if (is<SharedField>(kind.part)) {
            // A common field is stored in each possible owner. Its mode is
            // independent of the borrow of the enclosing enumeration.
            for (let i: uint32 = 0; i < rowCount(kind.part.members); i += 1) {
                const member = rowAt(kind.part.members, i);
                const index = member.field;
                const fields = this.program.fieldsOf(member.type);
                if (index !== null && fields !== null) {
                    return this.program.field(this.program.at(fields, index)).content.read();
                }
            }
        }
        return null;
    }

    wholeBinding(id: BindingRef): boolean {
        const routine = this.body.id;
        if (!is<Id<InstanceKey>>(routine)) {
            return false;
        }
        const binding = this.body.binding(id);
        if (!binding.mode.read()) {
            return false;
        }
        const declaration = binding.declaration;
        if (declaration !== null) {
            const statement: borrow<StatementKind<Use, Suspension, ItemDelivery>> =
                this.body.statement(declaration).kind;
            if (is<Declare<Use>>(statement)) {
                const initial: borrow<Use | null> = statement.initial;
                if (initial !== null) {
                    const kind: borrow<PublishedExpression> = this.body.expression(initial.expression).kind;
                    if (is<Projection<Use>>(kind) && (this.fieldView(kind) ?? false)) {
                        return false;
                    }
                }
            }
            const supply = this.layout.families.written.at(this.body.id).union(id);
            const declared = binding.declared;
            const closed = declared !== null && !this.program.types.open(declared);
            return (
                (closed || !this.layout.families.generic(routine)) &&
                this.layout.wholeUnion(binding.type, supply, false)
            );
        }
        const signature: borrow<Signature> = this.body.signature;
        const receiver = signature.receiver;
        if (receiver !== null && receiver.position === id.position) {
            return this.layout.wholeInput(routine, 0, binding.type);
        }
        for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
            if (rowAt(signature.parameters, i).position === id.position) {
                return this.layout.wholeInput(routine, receiver === null ? i : i + 1, binding.type);
            }
        }
        return false;
    }

    // The receiver or a parameter of this body.
    isInput(id: BindingRef): boolean {
        const receiver = this.body.signature.receiver;
        if (receiver !== null && receiver.position === id.position) {
            return true;
        }
        const parameters: borrow<List<BindingRef>> = this.body.signature.parameters;
        for (let i: uint32 = 0; i < rowCount(parameters); i += 1) {
            if (rowAt(parameters, i).position === id.position) {
                return true;
            }
        }
        return false;
    }

    constructor(program: Program, layout: Layout, body: SelectedBody, cleanup: owned<Cleanup>) {
        this.program = program;
        this.layout = layout;
        this.body = body;
        this.cleanup = move(cleanup);
    }
}
