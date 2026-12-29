// Whether the inputs of an external operation can give every loan that its result holds. No body shows it, so the types say it.
import type { Bindings } from "../../names/resolution/scopes.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { type Primitive, primitiveSelfType } from "../../syntax/tokens/leaves.js";
import type { ExternalHead } from "./bounded.js";
import { ruleOf } from "./categories.js";
import { conventionRoot } from "./origins.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Types } from "../../types/formation/formation.js";
import { expandOrigins, selectsLoan } from "../../types/relations/origin-projection.js";
import type { LoanPath, ResultBinding, ResultMode } from "../../types/rows/origins.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

// Only the explicitly named receiver of a handle can lend storage outside a copy.
// Its escape and the residual obligation are checked in the input contract.
export function lendsStorage(bindings: Bindings, types: Types, head: ExternalHead): boolean {
    if (head.owner === null || head.receiver === null || !head.receiver.read()) {
        return false;
    }
    const result = types.resultBinding(head.signature);
    if (!result.access.read() || result.count() !== 1 || result.at(0).parameter !== null || result.at(0).carried) {
        return false;
    }
    const rule = ruleOf(bindings, types.nominalOwner(head.owner));
    if (rule === null || !rule.handle()) {
        return false;
    }
    const syntax = bindings.syntax();
    const node = bindings.definition(head.declaration);
    const method = syntax.production(node);
    if (!is<Routine>(method) || method.result === null) {
        return false;
    }
    const annotation = conventionRoot(syntax, method.result.of(node));
    if (syntax.childCount(annotation) !== 3) {
        return false;
    }
    const source = syntax.production(conventionRoot(syntax, syntax.child(annotation, 2)));
    return is<Primitive>(source) && source.same(primitiveSelfType);
}

export class Supply implements ImplicitlyCopyable {
    private readonly signature: TypeId;
    // Null when the receiver cannot supply a loan.
    private readonly receiver: PassingMode | null;
    private readonly site: Span;

    constructor(signature: TypeId, receiver: PassingMode | null, site: Span) {
        this.signature = signature;
        this.receiver = receiver;
        this.site = site;
    }

    // Null if the work is refused. What still depends on a type parameter is no fault yet.
    complete(types: Types, reports: mut<Reports>): boolean | null {
        const binding: borrow<ResultBinding> = types.resultBinding(this.signature);
        for (let row: uint32 = 0; row < binding.count(); row += 1) {
            const enough = this.gives(types, binding, row, reports);
            if (enough === null || !enough) {
                return enough;
            }
        }
        const result = types.resultType(this.signature);
        if (!binding.access.value() || types.open(result)) {
            return true;
        }
        const found = expandOrigins(types, result, false, reports, this.site);
        if (found === null) {
            if (reports.stopped()) {
                return null;
            }
            throw new Error("Missing loan paths of a closed type");
        }
        const paths: borrow<List<LoanPath>> = found;
        // A function without an origin is one that holds no loan.
        for (let position: uint32 = 0; position < rowCount(paths); position += 1) {
            const path = rowAt(paths, position);
            if (!path.access.value() && !named(binding, path)) {
                return false;
            }
        }
        return true;
    }

    // Whether the origin in this row can be one. A loan for change needs an input that can be changed, or such a loan in it.
    private gives(types: Types, binding: ResultBinding, row: uint32, reports: mut<Reports>): boolean | null {
        const origin = binding.at(row);
        const wanted = origin.access;
        const parameter = origin.parameter;
        if (wanted.value()) {
            return true;
        }
        if (!origin.carried) {
            const mode = parameter === null ? this.receiver : types.parameterAccess(this.signature, parameter);
            return mode !== null && (mode.mutable() || (mode.read() && !wanted.mutable()));
        }
        // A receiver that is given away belongs to a class with loans, and there is no such class outside of the program yet.
        if (parameter === null) {
            return true;
        }
        const type = types.parameterType(this.signature, parameter);
        if (types.open(type)) {
            return true;
        }
        const found = expandOrigins(types, type, false, reports, this.site);
        if (found === null) {
            if (reports.stopped()) {
                return null;
            }
            throw new Error("Missing loan paths of a closed type");
        }
        const paths: borrow<List<LoanPath>> = found;
        for (let position: uint32 = 0; position < rowCount(paths); position += 1) {
            const path = rowAt(paths, position);
            if (reaches(path.access, wanted) && selectsLoan(path, binding, row)) {
                return true;
            }
        }
        return false;
    }
}

// What is in a function or an interface value has no access of its own.
function reaches(held: ResultMode, wanted: ResultMode): boolean {
    return held.value() || held.mutable() || !wanted.mutable();
}

function named(binding: ResultBinding, path: LoanPath): boolean {
    const width = path.fields.count();
    for (let row: uint32 = 0; row < binding.count(); row += 1) {
        if (binding.at(row).fieldCount() !== width) {
            continue;
        }
        let equal = true;
        for (let step: uint32 = 0; step < width; step += 1) {
            if (!binding.field(row, step).same(path.fields.at(step))) {
                equal = false;
            }
        }
        if (equal) {
            return true;
        }
    }
    return false;
}
