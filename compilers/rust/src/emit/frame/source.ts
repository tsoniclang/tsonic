import { Field, SharedField, Projection, type ExpressionKind } from "@core/bodies/expressions";
import { Declare, type StatementKind } from "@core/bodies/statements";
import type { Use, Suspension, ItemDelivery } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";
import type { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Cleanup } from "@program/targets/control/cleanup";
import { type borrow, is, move, type owned, type uint32 } from "@platform/core";
import { Host, type Domain, type SelectedBody, type Signature } from "@program/targets/control/bodies";

export function selectedBody(layout: Layout, number: uint32, domain: Domain): borrow<SelectedBody, layout> {
    const closed = layout.selection.body(number, domain);
    const id = closed.id;
    if (is<Id<InstanceKey>>(id) && is<Host>(domain)) {
        return layout.families.groups.implementation(layout.selection, id);
    }
    return closed;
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
    written(): borrow<SelectedBody, this> {
        const id = this.body.id;
        if (is<Id<InstanceKey>>(id) && this.layout.families.groups().instance(id).same(id)) {
            return this.layout.families.groups.written(this.layout.selection, id);
        }
        return this.body;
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
        const base = this.body.expression(kind.base.expression).type;
        if (is<Field>(kind.part)) {
            const fields = this.program.fieldsOf(base);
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
                    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = this.body.expression(
                        initial.expression,
                    ).kind;
                    if (is<Projection<Use>>(kind) && (this.fieldView(kind) ?? false)) {
                        return false;
                    }
                }
            }
            const supply = this.layout.selection.unions.binding(this.body.number, id.position);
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
