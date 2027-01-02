// The signature of a policy member whose interface has parameters. The interface writes it with the names K and V, the
// policy of a closed type with the types that stand for them.
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import { Host } from "@program/targets/control/bodies";
import type { Program } from "@program/rows/program";
import { type TypeId, Variable as TypeVariable } from "@types/rows/type-rows";
import { boundNames, memberBound, memberParameters } from "../../layout/generic/bounds.js";
import type { AppliedAnswer } from "../../layout/generic/applied.js";
import type { GenericForm } from "../../layout/generic/classes.js";
import type { Policies } from "../../layout/generic/policies.js";
import type { BoundArgument, OpenCall } from "../../layout/generic/contracts.js";
import type { Layout } from "../../layout/layout.js";
import { title } from "../../layout/platform.js";
import { NativeParameter, Scopes, Written } from "../../layout/scopes.js";
import { slotType } from "../../layout/typing.js";
import { MemberSignature } from "../../tree/choice.js";
import { distinct } from "../../tree/item.js";
import type { Variable } from "../../tree/routine.js";
import type { Type } from "../../tree/type.js";
import { bindingSlot } from "../frame/bindings.js";

// interface TakeItems<R, K, V, VItems> where VItems : struct, Items<V>
export function openMember(layout: Layout, member: uint32): MemberSignature | null {
    const call: borrow<OpenCall | null> = layout.shapes.table.routines.openCall(member);
    const sample = layout.shapes.table.routines.sample(member);
    if (call === null || sample === null) {
        return null;
    }
    const policies: borrow<Policies> = layout.shapes.table.generics.policies;
    let taken = new Set<string>();
    const own = variableName(layout, call, null, taken);
    let names: NativeParameter[] = [];
    for (let i: uint32 = 0; i < call.variables.len(); i += 1) {
        const name = variableName(layout, call, i, taken);
        const shape = variableOf(layout, call, i);
        names.push(new NativeParameter(name, "", shape.declaration.position, shape.position));
    }
    for (let i: uint32 = 0; i < names.len(); i += 1) {
        if (policies.needs(member, i)) {
            const row = names[i];
            names[i] = new NativeParameter(
                row.name,
                distinct(row.name + "Items", taken),
                row.declaration,
                row.position,
            );
        }
    }
    let bounds = "";
    for (let i: uint32 = 0; i < names.len(); i += 1) {
        if (names[i].policy.isEmpty()) {
            continue;
        }
        bounds += ` where ${names[i].policy} : struct, global::Tsonic.Runtime.Items<${names[i].name}>`;
        for (const asked of policies.needed(member, i)) {
            const passed: borrow<BoundArgument[] | null> = policies.neededWith(member, i, asked);
            bounds += ", " + memberBound(layout.shapes, names, names[i].name, asked, passed);
        }
    }
    return signature(layout, call, sample, new MemberNames(own, move(names), bounds));
}

// struct ItemsOwnership : TakeItems<Ownership, Place, State, StoredItems<State>>
export function closedMember(
    layout: Layout,
    member: uint32,
    type: uint32,
    own: string,
    method: uint32 | null,
): MemberSignature | null {
    const call: borrow<OpenCall | null> = layout.shapes.table.routines.openCall(member);
    const sample = layout.shapes.table.routines.sample(member);
    const passed: borrow<BoundArgument[] | null> = layout.shapes.table.generics.policies.supplies(type, member);
    if (call === null || sample === null) {
        return null;
    }
    if (passed === null) {
        throw new Error("Missing the arguments of a bound");
    }
    let names = memberParameters(layout.shapes, [], member, passed);
    const answer = method === null ? sample : new Id<InstanceKey>(method);
    return signature(layout, call, answer, new MemberNames(own, move(names), ""));
}

// struct ItemsUnion<Q, QItems> : MergeItems<Union<Q, QItems>, Region, TypeRow>
export function appliedMember(
    layout: Layout,
    member: uint32,
    form: GenericForm,
    own: string,
    answer: AppliedAnswer,
): MemberSignature | null {
    const call: borrow<OpenCall | null> = layout.shapes.table.routines.openCall(member);
    const given: borrow<BoundArgument[] | null> = answer.given;
    if (call === null || given === null) {
        return null;
    }
    let names = memberParameters(layout.shapes, form.names, member, given);
    return signature(layout, call, answer.method, new MemberNames(own, move(names), ""));
}

// What stands for the parameters of one interface: names in the interface itself, types in a policy.
class MemberNames {
    readonly own: string;
    readonly rows: NativeParameter[];
    readonly constraints: string;

    constructor(own: string, rows: owned<NativeParameter[]>, constraints: string) {
        this.own = own;
        this.rows = move(rows);
        this.constraints = constraints;
    }
}

function signature(layout: Layout, call: OpenCall, sample: Id<InstanceKey>, names: MemberNames): MemberSignature {
    const rows: borrow<NativeParameter[]> = names.rows;
    let parameters = boundNames(rows);
    let variables: TypeId[] = [call.owner];
    let all: NativeParameter[] = [new NativeParameter(names.own, "", 0, 0)];
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        // The identity stays that of the parameter, so each policy takes an input in the same way as the interface.
        const shape = variableOf(layout, call, i);
        variables.push(call.variables[i]);
        all.push(new NativeParameter(rows[i].name, rows[i].policy, shape.declaration.position, shape.position));
    }
    let scopes = new Scopes();
    scopes.openVariables(move(variables), move(all));
    const program: borrow<Program> = layout.shapes.program;
    const body = layout.shapes.selected.body(sample.position, new Host());
    let inputs: (Variable | null)[] = [];
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const id = rowAt(body.signature.parameters, i);
        const declared = program.types.parameterType(call.signature, i);
        if (!program.types.open(declared)) {
            inputs.push(null);
            continue;
        }
        const slot = slotType(layout.shapes, scopes, new Written(declared, body.binding(id).type, 0));
        inputs.push(bindingSlot(layout, body, id, slot));
    }
    const output = program.types.resultType(call.signature);
    let result: Type | null = program.types.open(output)
        ? slotType(layout.shapes, scopes, new Written(output, body.signature.result.type, 0))
        : null;
    return new MemberSignature(names.own, move(parameters), names.constraints, move(inputs), move(result));
}

function variableOf(layout: Layout, call: OpenCall, index: uint32): TypeVariable {
    const shape = layout.shapes.program.types.at(call.variables[index]).shape;
    if (!is<TypeVariable>(shape)) {
        throw new Error("Expected a parameter in a bound");
    }
    return shape;
}

function variableName(layout: Layout, call: OpenCall, index: uint32 | null, taken: mut<Set<string>>): string {
    const type = index === null ? call.owner : call.variables[index];
    const name = layout.shapes.program.parameterName(type) ?? `T${(index ?? 0) + 1}`;
    return distinct(title(name, layout.shapes.table.styleNames), taken);
}
