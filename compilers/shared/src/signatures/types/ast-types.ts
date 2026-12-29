// Which types lead to an AST: a class of the selected public graph, and everything that has one in a field, a part or an argument.
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { mut, uint32 } from "../../platform/core.js";
import { kindCallable, kindNominal, kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeList, TypeRow } from "../../types/rows/type-rows.js";
import type { Annotations } from "../inputs/type-syntax.js";

// The answers hold for the whole compilation, because no type and no class changes.
export class AstTypes {
    // 1 for a type that leads to an AST, 0 for one that does not.
    private answers: PairIndex;

    constructor() {
        this.answers = new PairIndex();
    }

    // The fields have the types that the class writes. What an application puts in for a parameter is one of its arguments.
    private static parts(
        bindings: Bindings,
        types: Types,
        annotations: Annotations,
        type: TypeId,
        output: mut<TypeList>,
    ): void {
        const kind = types.kind(type);
        if (kind.same(kindCallable)) {
            for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
                output.append(types.parameterType(type, i));
            }
            output.append(types.resultType(type));
            return;
        }
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
                output.append(types.alternative(type, i));
            }
            return;
        }
        if (!types.applied(type)) {
            return;
        }
        for (let i: uint32 = 0; i < types.argumentCount(type); i += 1) {
            output.append(types.argument(type, i));
        }
        if (!kind.same(kindNominal)) {
            return;
        }
        const owner = types.nominalOwner(type);
        for (let i: uint32 = 0; i < bindings.fieldCount(owner); i += 1) {
            const field = annotations.get(bindings.definition(bindings.fieldAt(owner, i)));
            if (field !== null) {
                output.append(field);
            }
        }
    }

    leads(this: mut<AstTypes>, bindings: Bindings, types: Types, annotations: Annotations, type: TypeId): boolean {
        const known = this.answers.lookup(type.position, 0);
        if (known !== null) {
            return known === 1;
        }
        let seen = new PairIndex();
        let visited = new IdList<TypeRow>();
        let pending = new IdList<TypeRow>();
        pending.append(type);
        while (pending.count() !== 0) {
            const next = pending.pop();
            const answer = this.answers.lookup(next.position, 0);
            const own =
                answer === null &&
                types.kind(next).same(kindNominal) &&
                bindings.belongsToGraph(types.nominalOwner(next));
            if (own || (answer !== null && answer === 1)) {
                this.answers.insert(type.position, 0, 1);
                return true;
            }
            if (answer !== null || seen.insert(next.position, 0, 0) !== null) {
                continue;
            }
            visited.append(next);
            AstTypes.parts(bindings, types, annotations, next, pending);
        }
        // Nothing was found behind any of them.
        for (let i: uint32 = 0; i < visited.count(); i += 1) {
            this.answers.insert(visited.at(i).position, 0, 0);
        }
        return false;
    }
}
