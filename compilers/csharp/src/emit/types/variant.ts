import type { Program } from "@program/rows/program";
import { slotName } from "../../tree/type.js";
import type { Definitions } from "@program/targets/definitions";
import type { Facts } from "@program/targets/selection/facts";
import { kindInterface } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { Shapes } from "../../layout/size.js";
import { openArm } from "../../layout/application.js";
import { becomes, distinct } from "../../layout/generic/answers.js";
import { constraints } from "../../layout/generic/bounds.js";
import type { GenericForm } from "../../layout/generic/classes.js";
import { Head } from "../../layout/generic/heads.js";
import type { Layout } from "../../layout/layout.js";
import { Root, Scopes, Written } from "../../layout/scopes.js";
import { slotType, structType } from "../../layout/typing.js";
import { armTag } from "../../layout/union.js";
import { Struct } from "../../tree/item.js";
import { formEnd } from "../cleanup/form.js";

export function variant(program: Program, layout: Layout, type: TypeId, members: TypeId[]): Struct {
    const form: borrow<GenericForm | null> = layout.shapes.table.generics.form(type);
    const native = structType(layout.shapes, type);
    let own = form === null ? native : native.named(layout.shapes.table.generics.definition(form));
    if (form !== null) {
        own.moveOnly = form.flags.moveOnly;
    }
    let result = new Struct(own);
    result.id = type.position;
    const head: borrow<Head | null> = form === null ? null : layout.shapes.table.generics.head(form);
    const number = form === null ? null : layout.shapes.table.generics.headNumber(form);
    let scopes = new Scopes(new Root(form === null ? null : form.own, number, null, ""));
    if (form !== null && head !== null) {
        result.stem = form.stem;
        result.parameters = head.names();
        result.constraints = constraints(layout.shapes, scopes, head);
    }
    const definitions: borrow<Definitions> = layout.shapes.table.definitions;
    const facts: borrow<Facts> = layout.shapes.selected.facts;
    let names = new Set<string>();
    let first = new Map<string, uint32>();
    let arms: TypeId[] = [];
    let eligible = !result.type.separate && !result.type.retained && !facts.hasDuty(type);
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        const armIndex = armTag(program, layout.shapes.table.generics, type, arm);
        if (armIndex === 0) {
            continue;
        }
        result.tags.push(armIndex);
        result.names.push(layout.shapes.table.payloads[armIndex]);
        const open = form === null ? arm : openArm(program, definitions, type, arm);
        const field = slotType(layout.shapes, scopes, new Written(open, 0));
        const key = slotName(field);
        const prior = first.get(key);
        if (prior !== null) {
            result.namedArms.insert(prior);
            result.namedArms.insert(armIndex);
        } else {
            first.set(key, armIndex);
        }
        const base = key === "object" || key === "global::@System.@ValueType";
        // The argument of a parameter can be any type, also one of the other alternatives.
        if (base || field.variable || program.types.kind(arm).same(kindInterface)) {
            result.namedArms.insert(armIndex);
        }
        if (
            base ||
            field.storage() ||
            field.stackOnly ||
            field.address ||
            field.borrowed ||
            field.view ||
            field.union ||
            field.indirect ||
            field.block ||
            field.moveOnly ||
            field.keyword.endsWith("?") ||
            facts.hasDuty(arm) ||
            facts.contents.hasRestrictedField(arm) ||
            facts.contents.hasExplicitHook(arm) ||
            !names.insert(field.keyword)
        ) {
            eligible = false;
        }
        result.fields.push(field);
        arms.push(open);
    }
    result.merges = merged(program, arms);
    // For T = uint32 the two alternatives of One<T> | One<uint32> are one type, and C# finds two conversions from it.
    for (let i: uint32 = 0; i < result.tags.len(); i += 1) {
        if (result.merges.containsKey(i)) {
            result.namedArms.insert(result.tags[i]);
        }
    }
    result.answers = asked(layout, type);
    if (result.answers && result.merges.len() !== 0) {
        throw new Error("Two forms of one union: " + result.stem);
    }
    result.unionPattern = eligible && result.merges.len() === 0 && result.fields.len() > 1;
    result.end = formEnd(layout, scopes, result, members);
    return move(result);
}

// Whether a generic definition takes an application of the union as its argument.
function asked(layout: Layout, type: TypeId): boolean {
    const shapes: borrow<Shapes> = layout.shapes;
    const own = shapes.table.generics.pattern(type);
    for (const position of shapes.table.variants.unions) {
        if (position === type.position || shapes.table.generics.pattern(new Id<TypeRow>(position)).same(own)) {
            return true;
        }
    }
    return false;
}

// T | Bad: an argument can make T a Bad, and the value is the alternative Bad then. One without a parameter comes first.
function merged(program: Program, arms: TypeId[]): Map<uint32, uint32[]> {
    let result = new Map<uint32, uint32[]>();
    for (let i: uint32 = 0; i < arms.len(); i += 1) {
        if (!program.types.open(arms[i])) {
            continue;
        }
        let closed: uint32[] = [];
        let later: uint32[] = [];
        for (let j: uint32 = 0; j < arms.len(); j += 1) {
            if (i === j || distinct(program.types, arms[i], arms[j])) {
                continue;
            }
            if (becomes(program.types, arms[i], arms[j])) {
                closed.push(j);
            } else if (j > i) {
                later.push(j);
            }
        }
        for (const j of later) {
            closed.push(j);
        }
        if (closed.len() !== 0) {
            result.set(i, move(closed));
        }
    }
    return move(result);
}
