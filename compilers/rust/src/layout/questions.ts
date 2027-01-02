import { Id } from "@base/identity/id";
import { is, type borrow, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Choice, type Fact, type Need } from "@program/targets/needs/need";
import type { Needs } from "@program/targets/needs/sites";
import { kindRecord } from "@types/domains/domains";
import { Variable, type TypeId } from "@types/rows/type-rows";

export function question(program: Program, declared: Needs, index: uint32): TypeId | null {
    const need = declared.at(new Id<Need>(index));
    const fact: borrow<Fact> = need.fact;
    if (!is<Choice>(fact) || fact.disposal || !is<Variable>(program.types.at(need.subject).shape)) {
        return null;
    }
    const predicate = declared.test(fact.test).predicate;
    if (predicate === null || program.types.open(predicate) || !program.types.kind(predicate).same(kindRecord)) {
        return null;
    }
    return predicate;
}
