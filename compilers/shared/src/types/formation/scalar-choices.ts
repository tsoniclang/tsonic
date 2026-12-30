import { is, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Types } from "./formation.js";
import { subjectType, type Subject } from "./bounds.js";
import { ScalarSet, noScalars } from "../builtins/open-numbers.js";
import { conditionTerms, Equal, Either, Together, type TypeId } from "../rows/type-rows.js";

function intersect(left: ScalarSet | null, right: ScalarSet | null): ScalarSet | null {
    if (left === null || right === null) {
        return left ?? right;
    }
    return new ScalarSet(left.bits & right.bits);
}

// Only a finite set of equalities can supply a domain. In a conjunction
// another requirement can restrict that domain but cannot enlarge it.
function choices(types: Types, predicate: TypeId): ScalarSet | null {
    const shape = types.at(predicate).shape;
    if (is<Equal>(shape)) {
        return ScalarSet.member(types.kind(shape.expected));
    }
    if (!is<Either | Together>(shape)) {
        return null;
    }
    const alternative = is<Either>(shape);
    let result: ScalarSet | null = null;
    const terms = conditionTerms(shape);
    for (let i: uint32 = 0; i < terms.count; i += 1) {
        const arm = choices(types, types.argument(terms, i));
        if (alternative) {
            if (arm === null) {
                return null;
            }
            result = (result ?? noScalars).withMembers(arm);
        } else {
            result = intersect(result, arm);
        }
    }
    return result;
}

export function scalarChoices(types: Types, subject: Subject): ScalarSet | null {
    const type = subjectType(subject);
    const kind = types.kind(type);
    if (!kind.open()) {
        return ScalarSet.member(kind);
    }
    const facts = types.bounds.conditions(subject);
    let result: ScalarSet | null = null;
    for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
        const fact = rowAt(facts, i);
        result = intersect(result, choices(types, fact.predicate));
    }
    return result !== null && result.bits !== 0 ? result : null;
}

export function numericChoices(types: Types, subject: Subject, open: boolean): ScalarSet | null {
    if (open && types.kind(subjectType(subject)).numeric()) {
        return null;
    }
    const set = scalarChoices(types, subject);
    return set !== null && set.numeric() ? set : null;
}
