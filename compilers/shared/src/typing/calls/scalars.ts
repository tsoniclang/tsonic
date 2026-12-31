import type { ScalarSet } from "../../types/builtins/open-numbers.js";
import { scalarChoices } from "../../types/formation/scalar-choices.js";
// LLD 5 §9. Enumerate distinct parameter identities, never argument positions.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import type { Span } from "../../source/span.js";
import { kindCallable, kindUnion } from "../../types/domains/domains.js";
import { assembledType, sameHead } from "../../types/relations/substitution.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueCALL03, issueCALL04 } from "../../diagnostics/codes.js";
import { Term } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Error, is, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { combined } from "./scalar-externals.js";
import { Coverage } from "../../signatures/contracts/scalar-calls.js";
import { declaredText } from "../../signatures/relations/declared-text.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { scalarCount, scalarKind } from "../../types/builtins/open-numbers.js";
import type { Types } from "../../types/formation/formation.js";
import {
    BaseProjection,
    noArguments,
    ParameterList,
    type TypeId,
    type TypeList,
    TypeRange,
    type TypeRow,
} from "../../types/rows/type-rows.js";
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

    private include(this: mut<Substitutions>, types: Types, type: TypeId, set: ScalarSet | null): void {
        if (set === null) {
            return;
        }
        const shape = types.at(type).shape;
        const variable = types.variable(is<BaseProjection>(shape) ? shape.subject : type);
        let i = this.parameters.count();
        for (let j: uint32 = 0; j < i; j += 1) {
            if (this.parameters.at(j).same(type)) {
                return;
            }
        }
        this.parameters.append(type);
        this.members.append(type);
        this.positions.append(0);
        this.domains.append(set.bits);
        while (i > 0) {
            const previous = this.parameters.at(i - 1);
            const prior = types.at(previous).shape;
            const other = types.variable(is<BaseProjection>(prior) ? prior.subject : previous);
            if (
                other.declaration.position < variable.declaration.position ||
                (other.declaration.same(variable.declaration) && other.position < variable.position)
            ) {
                break;
            }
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
            if (((bits >> member) & 1) === 0) {
                continue;
            }
            this.members.replace(i, types.existingPrimitive(scalarKind(member)));
            this.positions.replace(i, member);
            return true;
        }
        return false;
    }

    collect(
        this: mut<Substitutions>,
        context: Context,
        rows: TypedRows,
        inputs: Solution,
        overloads: Overloads,
    ): boolean {
        const types = context.headers.types();
        for (let i: uint32 = 0; i < inputs.invocation.count(); i += 1) {
            const id = inputs.value(i);
            if (id === null) {
                continue;
            }
            const type = rows.expressions.at(id).type;
            const set = scalarChoices(types, context.observed(rows, id));
            if (!types.open(type) || set === null || !types.kind(type).open()) {
                continue;
            }
            for (let j: uint32 = 0; j < overloads.count(); j += 1) {
                const candidate = overloads.choice(context.bindings, rows, j);
                if (!scalarInput(context, candidate.declaration, i)) {
                    continue;
                }
                this.include(types, type, set);
                break;
            }
        }
        for (let i: uint32 = 0; i < this.parameters.count(); i += 1) {
            if (!this.select(types, i, 0)) {
                throw new Error("Empty scalar bound");
            }
        }
        return this.parameters.count() !== 0;
    }

    next(this: mut<Substitutions>, types: Types): boolean {
        for (let i = this.parameters.count(); i > 0; i -= 1) {
            const start = this.positions.at(i - 1) + 1;
            if (this.select(types, i - 1, start)) {
                return true;
            }
            this.select(types, i - 1, 0);
        }
        return false;
    }

    describe(context: Context): string {
        let words = createText();
        for (let i: uint32 = 0; i < this.parameters.count(); i += 1) {
            if (i !== 0) {
                appendText(words, ", ");
            }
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
        if (tie) {
            reports.report(Finding.hinted(issueCALL04, site, other, detail));
        } else {
            reports.report(
                Finding.difference(
                    issueCALL03,
                    site,
                    other,
                    new Term("Callable", "one compatible overload"),
                    new Term("Type", detail),
                ),
            );
        }
    }
}

// A column contains the type at the same position in each winning signature.
// Keep a constant, recover a varying parameter, or apply one common constructor
// to the answers for its children. The work list also handles nested signatures.
class Assemble implements ImplicitlyCopyable {
    readonly column: TypeRange;
    readonly start: uint32;
    readonly union: boolean;

    constructor(column: TypeRange, start: uint32, union: boolean) {
        this.column = column;
        this.start = start;
        this.union = union;
    }
}

function leaf(types: Types, proof: Coverage, column: TypeRange): TypeId | null {
    const first = types.argument(column, 0);
    let constant = true;
    for (let i: uint32 = 1; i < column.count; i += 1) {
        if (!types.argument(column, i).same(first)) {
            constant = false;
        }
    }
    if (constant) {
        return first;
    }
    for (let j: uint32 = 0; j < proof.parameters.count; j += 1) {
        let matches = true;
        for (let i: uint32 = 0; i < column.count; i += 1) {
            if (!types.argument(column, i).same(types.argument(proof.at(i).members, j))) {
                matches = false;
                break;
            }
        }
        if (matches) {
            return types.argument(proof.parameters, j);
        }
    }
    return null;
}

function sameConstructor(types: Types, first: TypeId, other: TypeId): boolean {
    const left = types.at(first).contract;
    const right = types.at(other).contract;
    if (left === null ? right !== null : right === null || left.key() !== right.key()) {
        return false;
    }
    if (!types.kind(first).same(kindCallable)) {
        return sameHead(types, first, other) && types.argumentCount(first) === types.argumentCount(other);
    }
    if (
        !types.kind(other).same(kindCallable) ||
        !types.resultBindingId(first).same(types.resultBindingId(other)) ||
        types.parameterCount(first) !== types.parameterCount(other)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < types.parameterCount(first); i += 1) {
        if (!types.parameterAccess(first, i).same(types.parameterAccess(other, i))) {
            return false;
        }
    }
    return true;
}

function form(types: mut<Types>, first: TypeId, items: TypeList, reports: mut<Reports>, site: Span): TypeId | null {
    let result: TypeId | null = null;
    if (types.kind(first).same(kindCallable)) {
        let parameters = new ParameterList();
        const count = types.parameterCount(first);
        for (let i: uint32 = 0; i < count; i += 1) {
            parameters.append(items.at(i), types.parameterAccess(first, i));
        }
        const binding = types.resultBindingId(first);
        result = types.callable(parameters, items.at(count), binding);
    } else {
        result = assembledType(types, first, items, reports, site);
    }
    const contract = types.at(first).contract;
    if (result === null || contract === null) {
        return result;
    }
    return types.qualify(result, contract.sends, contract.shares, contract.once);
}

// Unions are normalized sets. A parameter can coincide with a fixed arm
// or another parameter in just some of the trials.
class Alternatives {
    private present: PairIndex;
    private covered: PairIndex;

    constructor(types: Types, column: TypeRange) {
        this.present = new PairIndex();
        this.covered = new PairIndex();
        for (let i: uint32 = 0; i < column.count; i += 1) {
            const type = types.argument(column, i);
            for (let j: uint32 = 0; j < types.memberCount(type); j += 1) {
                this.present.insert(i, types.member(type, j).position, 0);
            }
        }
    }

    include(this: mut<Alternatives>, types: Types, proof: Coverage, fixed: TypeId | null, parameter: uint32): boolean {
        let adds = false;
        for (let i: uint32 = 0; i < proof.count(); i += 1) {
            const member = fixed ?? types.argument(proof.at(i).members, parameter);
            if (this.present.lookup(i, member.position) === null) {
                return false;
            }
            if (this.covered.lookup(i, member.position) === null) {
                adds = true;
            }
        }
        if (!adds) {
            return false;
        }
        for (let i: uint32 = 0; i < proof.count(); i += 1) {
            const member = fixed ?? types.argument(proof.at(i).members, parameter);
            this.covered.insert(i, member.position, 0);
        }
        return true;
    }

    take(this: mut<Alternatives>, types: Types, row: uint32, type: TypeId, head: TypeId): TypeId | null {
        for (let j: uint32 = 0; j < types.memberCount(type); j += 1) {
            const member = types.member(type, j);
            if (this.covered.lookup(row, member.position) !== null || !sameConstructor(types, head, member)) {
                continue;
            }
            this.covered.insert(row, member.position, 0);
            return member;
        }
        return null;
    }

    remaining(types: Types, row: uint32, type: TypeId): TypeId | null {
        for (let j: uint32 = 0; j < types.memberCount(type); j += 1) {
            const member = types.member(type, j);
            if (this.covered.lookup(row, member.position) === null) {
                return member;
            }
        }
        return null;
    }
}

class Columns {
    private work: List<TypeRange | Assemble>;
    private answers: TypeList;
    private known: PairIndex;

    constructor() {
        this.work = createList<TypeRange | Assemble>();
        this.answers = new IdList<TypeRow>();
        this.known = new PairIndex();
    }

    private alternatives(this: mut<Columns>, types: mut<Types>, proof: Coverage, column: TypeRange): boolean {
        let choices = new Alternatives(types, column);
        const first = types.argument(column, 0);
        appendRow<TypeRange | Assemble>(this.work, new Assemble(column, this.answers.count(), true));
        for (let i: uint32 = 0; i < types.memberCount(first); i += 1) {
            const arm = types.member(first, i);
            if (choices.include(types, proof, arm, 0)) {
                this.answers.append(arm);
            }
        }
        for (let i: uint32 = 0; i < proof.parameters.count; i += 1) {
            if (choices.include(types, proof, null, i)) {
                this.answers.append(types.argument(proof.parameters, i));
            }
        }
        let parts = new IdList<TypeRow>();
        for (let j: uint32 = 0; j < types.memberCount(first); j += 1) {
            const arm = choices.remaining(types, 0, first);
            if (arm === null) {
                break;
            }
            parts.clear();
            for (let i: uint32 = 0; i < column.count; i += 1) {
                const part = choices.take(types, i, types.argument(column, i), arm);
                if (part === null) {
                    return false;
                }
                parts.append(part);
            }
            appendRow<TypeRange | Assemble>(this.work, types.list(parts));
        }
        for (let i: uint32 = 0; i < column.count; i += 1) {
            if (choices.remaining(types, i, types.argument(column, i)) !== null) {
                return false;
            }
        }
        return true;
    }

    private visit(this: mut<Columns>, types: mut<Types>, proof: Coverage, column: TypeRange): boolean {
        const found = this.known.lookup(column.domain, column.count);
        const answer = found === null ? leaf(types, proof, column) : new Id<TypeRow>(found);
        if (answer !== null) {
            this.answers.append(answer);
            return true;
        }
        for (let i: uint32 = 0; i < column.count; i += 1) {
            if (types.kind(types.argument(column, i)).same(kindUnion)) {
                return this.alternatives(types, proof, column);
            }
        }
        const head = types.argument(column, 0);
        for (let i: uint32 = 1; i < column.count; i += 1) {
            if (!sameConstructor(types, head, types.argument(column, i))) {
                return false;
            }
        }
        const callable = types.kind(head).same(kindCallable);
        const count = callable ? types.parameterCount(head) : types.argumentCount(head);
        appendRow<TypeRange | Assemble>(this.work, new Assemble(column, this.answers.count(), false));
        let parts = new IdList<TypeRow>();
        for (let j = callable ? count + 1 : count; j > 0; j -= 1) {
            parts.clear();
            for (let i: uint32 = 0; i < column.count; i += 1) {
                const type = types.argument(column, i);
                parts.append(
                    !callable
                        ? types.argument(type, j - 1)
                        : j > count
                          ? types.resultType(type)
                          : types.parameterType(type, j - 1),
                );
            }
            appendRow<TypeRange | Assemble>(this.work, types.list(parts));
        }
        return true;
    }

    signature(
        this: mut<Columns>,
        types: mut<Types>,
        proof: Coverage,
        site: Span,
        reports: mut<Reports>,
    ): TypeId | null {
        let items = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < proof.count(); i += 1) {
            items.append(proof.at(i).signature);
        }
        appendRow<TypeRange | Assemble>(this.work, types.list(items));
        while (rowCount(this.work) !== 0) {
            const task = popRow(this.work);
            if (is<TypeRange>(task)) {
                if (!reports.admitWork(chargeCandidate, task.count, site) || !this.visit(types, proof, task)) {
                    return null;
                }
            } else {
                items.clear();
                for (let i = task.start; i < this.answers.count(); i += 1) {
                    items.append(this.answers.at(i));
                }
                this.answers.truncate(task.start);
                const head = types.argument(task.column, 0);
                const result = task.union ? types.union(items, reports, site) : form(types, head, items, reports, site);
                if (result === null) {
                    return null;
                }
                this.known.insert(task.column.domain, task.column.count, result.position);
                this.answers.append(result);
            }
        }
        return this.answers.pop();
    }
}

export function compatible(first: Selected, other: Selected): boolean {
    const left = first.header;
    const right = other.header;
    const a = left.receiver;
    const b = right.receiver;
    if (a === null ? b !== null : b === null || !a.same(b)) {
        return false;
    }
    const x = left.suspension;
    const y = right.suspension;
    if (x === null ? y !== null : y === null || x.waits() !== y.waits() || x.yields() !== y.yields()) {
        return false;
    }
    return (left.external === null) === (right.external === null);
}

export function covered(
    context: mut<Context>,
    inputs: Solution,
    winners: List<DeclaredCall>,
    proof: owned<Coverage>,
    reports: mut<Reports>,
): DeclaredCall | null {
    const example: DeclaredCall = rowAt(winners, 0);
    const first = proof.at(0);
    const site = context.bindings.syntax().span(inputs.invocation.call);
    let columns = new Columns();
    const signature = columns.signature(context.headers.editTypes(), proof, site, reports);
    if (signature === null) {
        return null;
    }
    const types = context.headers.types();
    const subject = first.owner ?? types.argument(proof.parameters, 0);
    const result = types.resultType(signature);
    const source = example.target.header;
    const body = source.suspension === null ? result : source.bodyResult;
    const native = source.external;
    const external = native === null ? null : combined(context.headers, winners, native);
    if (native !== null && external === null) {
        return null;
    }
    const header = new CallableHeader(signature, source.receiver, body, external, source.suspension);
    const head = inputs.invocation.call;
    context.headers.editScalarCalls().publish(head, signature, move(proof));
    return new DeclaredCall(
        new Selected(first.declaration, subject, noArguments, header, head),
        result,
        example.receiver,
    );
}
