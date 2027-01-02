// What the type parameters of a declaration ask of their policies: where RItems : struct, Items<R>, TakeItems<R, K, V, VItems>.
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import { NativeParameter, Written } from "../scopes.js";
import type { Shapes } from "../size.js";
import { itemPolicy, itemType, slotName } from "../typing.js";
import type { Generics, GenericForm } from "./classes.js";
import type { BoundArgument } from "./contracts.js";

// `names` has every parameter that a bound can name, `own` those that the declaration introduces.
export function constraints(shapes: Shapes, names: NativeParameter[], own: NativeParameter[]): string {
    const generics: borrow<Generics> = shapes.table.generics;
    let text = "";
    for (const row of own) {
        if (row.policy.isEmpty()) {
            continue;
        }
        text += ` where ${row.policy} : struct, global::Tsonic.Runtime.Items<${row.name}>`;
        for (const member of generics.policies.bounds(row.declaration, row.position)) {
            const passed: borrow<BoundArgument[] | null> = generics.policies.passed(
                row.declaration,
                row.position,
                member,
            );
            text += ", " + memberBound(shapes, names, row.name, member, passed);
        }
    }
    return text;
}

export function formConstraints(shapes: Shapes, form: GenericForm): string {
    let text = constraints(shapes, form.names, form.names);
    for (const row of form.extras) {
        if (!row.policy.isEmpty()) {
            text += ` where ${row.policy} : struct, global::Tsonic.Runtime.Items<${row.name}>`;
        }
    }
    if (!form.hook.isEmpty()) {
        text += ` where ${form.hook} : struct, global::Tsonic.Runtime.EndHook<${form.definition()}>`;
    }
    return text;
}

// EqualItems<K>, CompilerServices.HashItems<K>, CompilerServices.TakeItems<R, K, V, VItems>
export function memberBound(
    shapes: Shapes,
    names: NativeParameter[],
    own: string,
    member: uint32,
    passed: BoundArgument[] | null,
): string {
    if (member === 0) {
        return `global::Tsonic.Runtime.EqualItems<${own}>`;
    }
    const generics: borrow<Generics> = shapes.table.generics;
    let text = own;
    if (passed !== null) {
        for (const name of boundNames(memberParameters(shapes, names, member, passed))) {
            text += ", " + name;
        }
    }
    return `CompilerServices.${generics.member(member)}Items<${text}>`;
}

// The types that stand for the parameters of the interface of a member, each with the policy that its signature needs.
export function memberParameters(
    shapes: Shapes,
    names: NativeParameter[],
    member: uint32,
    passed: BoundArgument[],
): NativeParameter[] {
    const generics: borrow<Generics> = shapes.table.generics;
    let result: NativeParameter[] = [];
    for (let i: uint32 = 0; i < passed.len(); i += 1) {
        const row = passed[i];
        const needs = generics.policies.needs(member, i);
        const closed = row.closed;
        if (closed !== null) {
            const item = itemType(shapes, null, new Written(null, new Id<TypeRow>(closed.position), 0));
            const policy = needs ? itemPolicy(shapes, item) : "";
            result.push(new NativeParameter(slotName(item), policy, 0, 0));
            continue;
        }
        const own = named(names, row);
        if (own === null || own.name.isEmpty() || (needs && own.policy.isEmpty())) {
            throw new Error("Missing a parameter that a bound names");
        }
        result.push(new NativeParameter(own.name, needs ? own.policy : "", row.declaration, row.position));
    }
    return move(result);
}

// K, V, VItems
export function boundNames(rows: NativeParameter[]): string[] {
    let result: string[] = [];
    for (const row of rows) {
        result.push(row.name);
    }
    for (const row of rows) {
        if (!row.policy.isEmpty()) {
            result.push(row.policy);
        }
    }
    return move(result);
}

function named(names: NativeParameter[], row: BoundArgument): NativeParameter | null {
    for (const name of names) {
        if (name.declaration === row.declaration && name.position === row.position) {
            return name;
        }
    }
    return null;
}
