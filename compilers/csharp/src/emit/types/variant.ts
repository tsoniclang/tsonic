import type { Program } from "@program/rows/program";
import { slotName } from "../../tree/type.js";
import type { Definitions } from "@program/targets/definitions";
import type { Facts } from "@program/targets/selection/facts";
import { kindInterface } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { Shapes } from "../../layout/size.js";
import { openArm } from "../../layout/application.js";
import { becomes, distinct } from "../../layout/generic/answers.js";
import { constraints } from "../../layout/generic/bounds.js";
import type { GenericForm, Generics } from "../../layout/generic/classes.js";
import { Head } from "../../layout/generic/heads.js";
import type { Layout } from "../../layout/layout.js";
import { Root, Scopes, Written } from "../../layout/scopes.js";
import { itemType, slotType, structType } from "../../layout/typing.js";
import { armTag, sameStruct, withAbsence } from "../../layout/union.js";
import { InsideArm, Struct, UnionPart } from "../../tree/item.js";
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
    result.inside = insideArms(program, layout, arms);
    // A T that is such a union goes through the same constructor function as a T that is the alternative.
    for (let i: uint32 = 0; result.inside.len() !== 0 && i < arms.len(); i += 1) {
        if (is<Variable>(program.types.at(arms[i]).shape) && !result.merges.containsKey(i)) {
            result.merges.set(i, []);
        }
    }
    // For T = uint32 the two alternatives of One<T> | One<uint32> are one type, and C# finds two conversions from it.
    for (let i: uint32 = 0; i < result.tags.len(); i += 1) {
        if (result.merges.containsKey(i)) {
            result.namedArms.insert(result.tags[i]);
        }
    }
    result.answers = asked(layout, type);
    if (result.answers) {
        result.parts = parts(program, layout, scopes, type, result.tags);
    }
    result.nested = nested(program, layout, type);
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
        const other = new Id<TypeRow>(position);
        if (sameStruct(layout.shapes.program, other, type) || shapes.table.generics.pattern(other).same(own)) {
            return true;
        }
    }
    return false;
}

// Whether two unions have one struct.
function together(program: Program, layout: Layout, left: TypeId, right: TypeId): boolean {
    const generics: borrow<Generics> = layout.shapes.table.generics;
    return sameStruct(program, left, right) || generics.pattern(left).same(generics.pattern(right));
}

// The arguments that give several alternatives of this union, with the alternatives that they give.
function parts(program: Program, layout: Layout, scopes: mut<Scopes>, type: TypeId, tags: uint32[]): UnionPart[] {
    const shapes: borrow<Shapes> = layout.shapes;
    const generics: borrow<Generics> = shapes.table.generics;
    let result: UnionPart[] = [];
    let names = new Set<string>();
    for (const row of shapes.table.parts.rows) {
        if (!together(program, layout, row.union, type)) {
            continue;
        }
        const native = itemType(shapes, scopes, new Written(row.part, 0));
        if (!names.insert(slotName(native))) {
            continue;
        }
        const whole = sameStruct(program, row.union, row.part);
        let part = new UnionPart(native, withAbsence(program, row.part), whole);
        for (let i: uint32 = 0; !whole && i < program.types.memberCount(row.part); i += 1) {
            const member = program.types.member(row.part, i);
            const tag = armTag(program, generics, row.union, member);
            if (tag === 0) {
                continue;
            }
            const at = positionOf(tags, tag);
            if (at === null || program.types.open(openArm(program, shapes.table.definitions, row.union, member))) {
                throw new Error(
                    "An argument names alternatives that the declaration of the union writes with parameters",
                );
            }
            part.fields.push(at);
            part.tags.push(armTag(program, generics, row.part, member));
        }
        result.push(move(part));
    }
    return move(result);
}

function positionOf(tags: uint32[], tag: uint32): uint32 | null {
    for (let i: uint32 = 0; i < tags.len(); i += 1) {
        if (tags[i] === tag) {
            return i;
        }
    }
    return null;
}

function nested(program: Program, layout: Layout, type: TypeId): boolean | null {
    let result: boolean | null = null;
    for (const position of layout.shapes.table.parts.unions) {
        const part = new Id<TypeRow>(position);
        if (!together(program, layout, part, type)) {
            continue;
        }
        const absent = withAbsence(program, part);
        if (result !== null && result !== absent) {
            throw new Error("One part of a union with null and without it");
        }
        result = absent;
    }
    return result;
}

// For T = Lost | Bad the value of a T can be the Bad that the declaration names itself.
function insideArms(program: Program, layout: Layout, arms: TypeId[]): InsideArm[] {
    const shapes: borrow<Shapes> = layout.shapes;
    let result: InsideArm[] = [];
    let open = false;
    for (const arm of arms) {
        open = open || is<Variable>(program.types.at(arm).shape);
    }
    if (!open) {
        return move(result);
    }
    let scopes = new Scopes(null);
    for (const position of shapes.table.parts.given) {
        const union = new Id<TypeRow>(position);
        const native = itemType(shapes, scopes, new Written(union, 0));
        for (let i: uint32 = 0; i < arms.len(); i += 1) {
            for (let j: uint32 = 0; !program.types.open(arms[i]) && j < program.types.memberCount(union); j += 1) {
                if (program.types.member(union, j).same(arms[i])) {
                    const tag = armTag(program, shapes.table.generics, union, arms[i]);
                    result.push(new InsideArm(native, tag, i));
                }
            }
        }
    }
    return move(result);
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
