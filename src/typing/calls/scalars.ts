// LLD 5 §9. Enumerate distinct parameter identities, never argument positions.
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueCALL03, issueCALL04 } from "../../diagnostics/codes.js";
import { Term } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Error, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { rowAt, type List } from "../../platform/list.js";
import { combined } from "./scalar-externals.js";
import { Coverage } from "../../signatures/contracts/scalar-calls.js";
import { declaredText } from "../../signatures/relations/declared-text.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { scalarCount, scalarKind } from "../../types/builtins/open-numbers.js";
import type { Types } from "../../types/formation/formation.js";
import { noArguments, ParameterList, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import { Selected } from "../rows/targets.js";
import { DeclaredCall } from "./calls.js";
import { scalarInput } from "./scalar-inputs.js";
import type { Overloads } from "../inference/overloads.js";
import type { Solution } from "./solutions.js";

export class Substitutions {
    parameters: IdList<TypeRow>;
    members: IdList<TypeRow>;
    private positions: Uint32Vector;
    private domains: Uint32Vector;

    constructor() {
        this.parameters = new IdList<TypeRow>();
        this.members = new IdList<TypeRow>();
        this.positions = new Uint32Vector(0xffff_ffff);
        this.domains = new Uint32Vector(0xffff_ffff);
    }

    private include(this: mut<Substitutions>, types: Types, type: TypeId): void {
        const set = types.scalars(type);
        if (set === null) return;
        const variable = types.variable(type);
        let i = this.parameters.count();
        for (let j: uint32 = 0; j < i; j += 1) if (this.parameters.at(j).same(type)) return;
        this.parameters.append(type);
        this.members.append(type);
        this.positions.append(0);
        this.domains.append(set.bits);
        while (i > 0) {
            const previous = this.parameters.at(i - 1);
            const other = types.variable(previous);
            if (other.declaration.position < variable.declaration.position
                || (other.declaration.same(variable.declaration) && other.position < variable.position)) break;
            this.parameters.replace(i, previous);
            const domain = this.domains.at(i - 1);
            this.domains.replace(i, domain);
            i -= 1;
        }
        this.parameters.replace(i, type);
        this.domains.replace(i, set.bits);
    }

    private select(this: mut<Substitutions>, types: Types, i: uint32, start: uint32): boolean {
        const bits = this.domains.at(i);
        for (let member = start; member < scalarCount; member += 1) {
            if (((bits >> member) & 1) === 0) continue;
            this.members.replace(i, types.existingPrimitive(scalarKind(member)));
            this.positions.replace(i, member);
            return true;
        }
        return false;
    }

    collect(this: mut<Substitutions>, context: Context, rows: TypedRows, inputs: Solution, overloads: Overloads): boolean {
        const types = context.headers.types();
        for (let i: uint32 = 0; i < inputs.invocation.count(); i += 1) {
            const id = inputs.value(i);
            if (id === null) continue;
            const type = rows.expressions.at(id).type;
            if (!types.open(type) || types.scalars(type) === null) continue;
            for (let j: uint32 = 0; j < overloads.count(); j += 1) {
                const candidate = overloads.choice(context.bindings, rows, j);
                if (!scalarInput(context, candidate.declaration, i)) continue;
                this.include(types, type);
                break;
            }
        }
        for (let i: uint32 = 0; i < this.parameters.count(); i += 1) {
            if (!this.select(types, i, 0)) throw new Error("Empty scalar bound");
        }
        return this.parameters.count() !== 0;
    }

    next(this: mut<Substitutions>, types: Types): boolean {
        for (let i = this.parameters.count(); i > 0; i -= 1) {
            const start = this.positions.at(i - 1) + 1;
            if (this.select(types, i - 1, start)) return true;
            this.select(types, i - 1, 0);
        }
        return false;
    }

    describe(context: Context): string {
        let words = createText();
        for (let i: uint32 = 0; i < this.parameters.count(); i += 1) {
            if (i !== 0) appendText(words, ", ");
            appendText(words, declaredText(context.bindings, context.headers, this.parameters.at(i)));
            appendText(words, " = ");
            appendText(words, declaredText(context.bindings, context.headers, this.members.at(i)));
        }
        return finishText(words);
    }

    refuse(context: Context, inputs: Solution, related: DeclarationId, tie: boolean, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const site = syntax.span(inputs.invocation.call);
        const other = syntax.span(context.bindings.nameNode(related));
        const detail = this.describe(context);
        if (tie) reports.report(Finding.hinted(issueCALL04, site, other, detail));
        else reports.report(Finding.difference(issueCALL03, site, other,
            new Term("Callable", "one compatible overload"), new Term("Type", detail)));
    }
}

// A column must either stay fixed or follow one of the same parameters
// throughout the product. No union or run-time discrimination is introduced.
function column(types: Types, proof: Coverage, slot: uint32 | null): TypeId | null {
    const first = proof.at(0).signature;
    const initial = slot === null ? types.resultType(first) : types.parameterType(first, slot);
    let constant = true;
    for (let i: uint32 = 0; i < proof.count(); i += 1) {
        const signature = proof.at(i).signature;
        if (!types.resultBindingId(first).same(types.resultBindingId(signature))) return null;
        if (types.parameterCount(signature) !== types.parameterCount(first)) return null;
        if (slot !== null && !types.parameterAccess(first, slot).same(types.parameterAccess(signature, slot))) return null;
        const value = slot === null ? types.resultType(signature) : types.parameterType(signature, slot);
        if (!initial.same(value)) constant = false;
    }
    if (constant) return initial;
    for (let j: uint32 = 0; j < proof.parameters.count; j += 1) {
        let matches = true;
        for (let i: uint32 = 0; i < proof.count(); i += 1) {
            const signature = proof.at(i).signature;
            const type = slot === null ? types.resultType(signature) : types.parameterType(signature, slot);
            if (!type.same(types.argument(proof.at(i).members, j))) {
                matches = false;
                break;
            }
        }
        if (matches) return types.argument(proof.parameters, j);
    }
    return null;
}

export function compatible(first: Selected, other: Selected): boolean {
    const left = first.header;
    const right = other.header;
    const a = left.receiver;
    const b = right.receiver;
    if (a === null ? b !== null : b === null || !a.same(b)) return false;
    const x = left.suspension;
    const y = right.suspension;
    if (x === null ? y !== null : y === null || x.waits() !== y.waits() || x.yields() !== y.yields()) return false;
    return (left.external === null) === (right.external === null);
}

export function covered(context: mut<Context>, inputs: Solution, winners: List<DeclaredCall>, proof: owned<Coverage>): DeclaredCall | null {
    const example: DeclaredCall = rowAt(winners, 0);
    const first = proof.at(0);
    const types = context.headers.types();
    const subject = first.owner ?? types.argument(proof.parameters, 0);
    const binding = types.resultBindingId(first.signature);
    let parameters = new ParameterList();
    for (let i: uint32 = 0; i < types.parameterCount(first.signature); i += 1) {
        const type = column(types, proof, i);
        if (type === null) return null;
        parameters.append(type, types.parameterAccess(first.signature, i));
    }
    const result = column(types, proof, null);
    if (result === null) return null;
    const signature = context.headers.editTypes().callable(parameters, result, binding);
    const source = example.target.header;
    const body = source.suspension === null ? result : source.bodyResult;
    const native = source.external;
    const external = native === null ? null : combined(context.headers, winners, native);
    if (native !== null && external === null) return null;
    const header = new CallableHeader(signature, source.receiver, body, external, source.suspension);
    const head = inputs.invocation.call;
    context.headers.editScalarCalls().publish(head, signature, move(proof));
    return new DeclaredCall(new Selected(first.declaration, subject, noArguments, header, head), result, example.receiver);
}
