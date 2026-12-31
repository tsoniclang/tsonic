import { is, type mut, type uint32 } from "../../platform/core.js";
import { Equal, Claim, Variable, Together, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { Assumption, Scope, type ScopeId, subjectOf } from "../../types/formation/bounds.js";
import { IdList } from "../../base/identity/list.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";

// Declarations add only unconditional reverse equalities to a child. Trials
// keep all projected premises local and never change the caller's obligations or layout.
export class Premises {
    private plan: Scope;
    private trial: boolean;
    private local: ScopeId | null;

    constructor(scope: Scope, trial: boolean) {
        this.plan = scope;
        this.trial = trial;
        this.local = null;
    }

    private child(this: mut<Premises>, types: mut<Types>): ScopeId {
        const local = this.local;
        if (local !== null) {
            return local;
        }
        const next = types.bounds.enter(this.plan);
        this.local = next;
        return next;
    }

    add(
        this: mut<Premises>,
        types: mut<Types>,
        formal: TypeId,
        fact: Assumption,
        syntax: Syntax,
        reports: mut<Reports>,
    ): boolean {
        const id = this.plan.owner;
        if (this.trial) {
            const local = this.child(types);
            types.bounds.assume(subjectOf(local, formal), fact);
        }
        let pending = new IdList<TypeRow>();
        pending.append(fact.predicate);
        while (pending.count() !== 0) {
            if (!reports.admitWork(chargeHeaders, 1, syntax.span(fact.site))) {
                return false;
            }
            const shape = types.at(pending.pop()).shape;
            if (is<Together>(shape)) {
                for (let k: uint32 = 0; k < shape.terms.count; k += 1) {
                    pending.append(types.argument(shape.terms, k));
                }
            } else if (is<Claim>(shape) && !this.trial) {
                const contract: TypeId = shape.contract;
                const owner = types.nominalOwner(contract);
                for (let k: uint32 = 0; k < types.argumentCount(contract); k += 1) {
                    if (types.layouts.loanless(owner, k)) {
                        const argument = types.at(types.argument(contract, k)).shape;
                        if (is<Variable>(argument) && argument.declaration.same(id)) {
                            types.layouts.declareLoanless(id, argument.position);
                        }
                    }
                }
            } else if (is<Equal>(shape) && !shape.expected.same(formal)) {
                const other: TypeId = shape.expected;
                const local = this.child(types);
                const reverse = types.predicate(new Equal(formal));
                types.bounds.assume(subjectOf(local, other), new Assumption(reverse, fact.site));
            }
        }
        return true;
    }

    finish(this: mut<Premises>, types: mut<Types>): ScopeId | null {
        const local = this.local;
        if (local !== null) {
            types.bounds.seal(local);
        }
        return local;
    }
}
