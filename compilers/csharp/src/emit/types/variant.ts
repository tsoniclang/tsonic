import { openForm, moveOnly } from "./form.js";
import { formEnd } from "../cleanup/form.js";
import { kindInterface } from "@types/domains/domains";
import type { Facts } from "@program/targets/selection/facts";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { aggregateType, slotType } from "../../layout/typing.js";
import { armTag } from "../../layout/union.js";
import type { Definitions } from "@program/targets/definitions";
import { openArm } from "../../layout/application.js";
import { formConstraints } from "../../layout/generic/bounds.js";
import { type GenericForm } from "../../layout/generic/classes.js";
import { Scopes, Written } from "../../layout/scopes.js";
import { Struct } from "../../tree/item.js";

export function variant(program: Program, layout: Layout, type: TypeId, members: TypeId[]): Struct {
    const form: borrow<GenericForm | null> = layout.shapes.table.generics.form(type);
    const native = aggregateType(layout.shapes, type);
    let own = form === null ? native : native.named(form.definition());
    if (form !== null) {
        own.moveOnly = moveOnly(layout.shapes, members);
    }
    let result = new Struct(own);
    result.id = type.position;
    let scopes = new Scopes();
    if (form !== null) {
        openForm(layout.shapes, form, scopes);
        result.stem = form.stem;
        result.parameters = form.list();
        result.constraints = formConstraints(layout.shapes, form);
    }
    const definitions: borrow<Definitions> = layout.shapes.table.definitions;
    const facts: borrow<Facts> = layout.shapes.selected.facts;
    let names = new Set<string>();
    let first = new Map<string, uint32>();
    let eligible = !result.type.separate && !result.type.retained && !facts.hasDuty(type);
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        const armIndex = armTag(program, layout.shapes.table.generics, type, arm);
        if (armIndex === 0) {
            continue;
        }
        if (form === null && layout.releasing.has(arm)) {
            result.ended.insert(result.tags.len());
        }
        result.tags.push(armIndex);
        result.names.push(layout.shapes.table.payloads[armIndex]);
        const open = form === null ? null : openArm(program, definitions, type, arm);
        const field = slotType(layout.shapes, scopes, new Written(open, arm, 0));
        const key = field.indirect ? "global::Tsonic.Runtime.Owner" : field.keyword;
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
    }
    result.unionPattern = eligible && result.fields.len() > 1;
    if (form !== null) {
        result.end = formEnd(layout, scopes, result, members);
    }
    return move(result);
}
