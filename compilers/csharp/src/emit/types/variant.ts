import { kindInterface } from "@types/domains/domains";
import type { Facts } from "@program/targets/selection/facts";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { armType, aggregateType } from "../../layout/shape.js";
import { armTag } from "../../layout/union.js";
import { Struct } from "../../tree/item.js";

export function variant(program: Program, layout: Layout, type: TypeId): Struct {
    let result = new Struct(aggregateType(layout.shapes, type));
    result.id = type.position;
    const facts: borrow<Facts> = layout.shapes.selected.facts;
    let names = new Set<string>();
    let first = new Map<string, uint32>();
    let eligible = !result.type.separate && !result.type.retained && !facts.hasDuty(type);
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        const armIndex = armTag(program, arm);
        if (armIndex === 0) {
            continue;
        }
        result.tags.push(armIndex);
        result.names.push(layout.shapes.table.payloads[armIndex]);
        let field = armType(layout.shapes, arm);
        const key = field.indirect ? "global::Tsonic.Runtime.Owner" : field.keyword;
        const prior = first.get(key);
        if (prior !== null) {
            result.namedArms.insert(prior);
            result.namedArms.insert(armIndex);
        } else {
            first.set(key, armIndex);
        }
        const base = key === "object" || key === "global::@System.@ValueType";
        if (base || program.types.kind(arm).same(kindInterface)) {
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
        const product = layout.shapes.table.products.get(arm.position);
        if (product !== null && product.storedIn.contains(type.position)) {
            result.storedFields.set(result.fields.len(), product.storageName);
        }
        result.fields.push(field);
    }
    result.unionPattern = eligible && result.fields.len() > 1;
    return move(result);
}
