import type { ScalarTrial } from "../context/trials.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueCALL06 } from "../../diagnostics/codes.js";
import { chargeCandidate, chargeExpression } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { ungroup } from "../../names/modules/resolution.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Kind, kindArray, kindNever } from "../../types/domains/domains.js";
import type { TypeId, TypeList, TypeRow } from "../../types/rows/type-rows.js";
import { countOf, gathering } from "../collections/arrays.js";
import { ArrowResults } from "./arrow-results.js";
import { parameterCount, resolveWritten, written } from "../closures/arrows.js";
import type { TypedRows } from "../rows/body.js";
import { type Brackets, brackets } from "../collections/brackets.js";
import { ArrowSite } from "../closures/captures.js";
import { PartialCall } from "../inputs/callee.js";
import { Question } from "../inference/claims.js";
import { DeclaredCall, type Invocation } from "./calls.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, type TypedExpression, Undecided } from "../rows/expressions.js";
import { Inference } from "../inference/inference.js";
import { silent } from "../inference/interfaces.js";
import { LiteralInput, WrittenNumber } from "../values/literals.js";
import type { Overloads } from "../inference/overloads.js";
import { namedQuote, quotedInput, quotedNode } from "./quoting.js";
import { ArraySite, waiting } from "./waiting.js";

// The array literal with this number.
export class ArrayOperand implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

// An argument that has a value, or what it is while it waits.
type Operand = ExpressionId | WrittenNumber | ArrowSite | ArrayOperand;

// The arguments of a call whose parameters are not known yet. Only an argument that waits has no value.
export class Solution {
    readonly invocation: Invocation;
    private readonly target: PartialCall | Overloads;
    // The last argument comes first.
    private operands: List<Operand>;
    private projected: List<Operand> | null;
    private arrays: List<Brackets>;
    private elements: PairIndex;

    constructor(invocation: Invocation, target: PartialCall | Overloads) {
        this.invocation = invocation;
        this.target = target;
        this.operands = createList<Operand>();
        this.projected = null;
        this.arrays = createList<Brackets>();
        this.elements = new PairIndex();
    }

    // False after a finding in a type that an arrow writes.
    collect(
        this: mut<Solution>,
        context: mut<Context>,
        rows: TypedRows,
        results: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): boolean {
        let sound = true;
        for (let i = this.invocation.count(); i > 0 && !reports.stopped(); i -= 1) {
            const waits = waiting(context, this.target, this.invocation, i - 1);
            if (!is<ArraySite>(waits)) {
                if (is<ArrowSite>(waits) && !resolveWritten(context, waits.arrow, reports)) {
                    sound = false;
                }
                appendRow<Operand>(this.operands, waits ?? results.pop());
                continue;
            }
            let array = brackets(context, waits.node, reports);
            if (reports.stopped()) {
                return false;
            }
            array.take(context, rows, results);
            array.list(this.elements);
            appendRow<Operand>(this.operands, new ArrayOperand(rowCount(this.arrays)));
            appendRow(this.arrays, move(array));
        }
        for (let index: uint32 = 0; index < this.invocation.quoted; index += 1) {
            const arrow = ungroup(context.bindings.syntax(), this.invocation.quotedArgument(context.bindings, index));
            if (namedQuote(context, arrow) === null && !resolveWritten(context, arrow, reports)) {
                sound = false;
            }
        }
        return sound && !reports.stopped();
    }

    // A trial shadows argument types without modifying an existing row.
    // The outer Attempt discards the temporary expression ids.
    specialize(this: mut<Solution>, context: Context, rows: mut<TypedRows>, choice: ScalarTrial): void {
        let projected = createList<Operand>();
        for (let i: uint32 = 0; i < rowCount(this.operands); i += 1) {
            const operand: Operand = rowAt(this.operands, i);
            if (is<Id<TypedExpression>>(operand)) {
                const value: TypedExpression = rows.expressions.at(operand);
                const type = choice.member(context.headers.types(), value.type);
                if (!type.same(value.type)) {
                    appendRow<Operand>(projected, rows.expression(value.node, type, value.meaning));
                    continue;
                }
            }
            appendRow(projected, operand);
        }
        this.projected = move(projected);
    }

    restore(this: mut<Solution>): void {
        this.projected = null;
    }

    private operand(position: uint32): Operand {
        const projected: borrow<List<Operand> | null> = this.projected;
        const index = rowCount(this.operands) - 1 - position;
        return projected === null ? rowAt(this.operands, index) : rowAt(projected, index);
    }

    arrow(position: uint32): ArrowSite | null {
        const operand = this.operand(position);
        return is<ArrowSite>(operand) ? operand : null;
    }

    value(position: uint32): ExpressionId | null {
        const operand = this.operand(position);
        return is<Id<TypedExpression>>(operand) ? operand : null;
    }

    number(position: uint32): WrittenNumber | null {
        const operand = this.operand(position);
        return is<WrittenNumber>(operand) ? operand : null;
    }

    // An array literal that waits.
    listed(position: uint32): ArrayOperand | null {
        const operand = this.operand(position);
        return is<ArrayOperand>(operand) ? operand : null;
    }

    array(operand: ArrayOperand): borrow<Brackets, this> {
        return rowAt(this.arrays, operand.position);
    }

    private conflict(context: Context, solution: Inference, index: uint32, reports: mut<Reports>): void {
        if (reports.stopped()) {
            return;
        }
        const syntax = context.bindings.syntax();
        const related =
            solution.conflict() ?? this.invocation.parameter(context.bindings, solution.call.callee.declaration, index);
        reports.report(
            Finding.plain(
                issueCALL06,
                syntax.span(this.invocation.argument(context.bindings, index)),
                syntax.span(related),
            ),
        );
    }

    // What the types of the values say, or what the written parts of the arrows say.
    private evidence(
        context: mut<Context>,
        rows: TypedRows,
        solution: mut<Inference>,
        arrows: boolean,
        reports: mut<Reports>,
    ): boolean {
        const count = this.invocation.count();
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(this.invocation.call))) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const operand = this.operand(i);
            if (is<WrittenNumber>(operand) || is<ArrowSite>(operand) !== arrows) {
                continue;
            }
            if (is<ArrayOperand>(operand)) {
                const array = this.array(operand);
                const input = solution.input(i);
                if (!array.sound) {
                    return false;
                }
                if (array.tell(context, solution, input, false, reports)) {
                    continue;
                }
                this.conflict(context, solution, i, reports);
                return false;
            }
            const node = this.invocation.argument(context.bindings, i);
            let given: TypeId | NodeId = node;
            if (is<ArrowSite>(operand)) {
                given = operand.arrow;
            } else {
                const value = rows.expressions.at(operand);
                if (is<Faulty>(value.meaning)) {
                    return false;
                }
                if (is<Undecided>(value.meaning)) {
                    continue;
                }
                // A value that never arrives says nothing about its type.
                if (context.headers.types().kind(value.type).same(kindNever)) {
                    continue;
                }
                const wanted = solution.input(i);
                const subject = context.observed(rows, operand);
                if (silent(context, wanted, subject, node, reports)) {
                    continue;
                }
                given = value.type;
            }
            const pattern = solution.input(i);
            if (solution.match(context, pattern, given, node, reports)) {
                continue;
            }
            this.conflict(context, solution, i, reports);
            return false;
        }
        return true;
    }

    private defaults(context: mut<Context>, solution: mut<Inference>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const listed = this.listed(i);
            const input = solution.input(i);
            if (listed !== null && !this.array(listed).tell(context, solution, input, true, reports)) {
                this.conflict(context, solution, i, reports);
                return false;
            }
            const number = this.number(i);
            if (number === null) {
                continue;
            }
            const types = context.headers.types();
            const type = types.existingPrimitive(new Kind(number.preferred()));
            const node = this.invocation.argument(context.bindings, i);
            const slot = solution.taker(context, input, node, reports);
            if (solution.literal(slot, type, node)) {
                continue;
            }
            this.conflict(context, solution, i, reports);
            return false;
        }
        return true;
    }

    // What the arrows for `ast` parameters write says something about the type arguments. Their bodies say nothing.
    private quoted(context: mut<Context>, solution: mut<Inference>, reports: mut<Reports>): boolean {
        const invocation = this.invocation;
        for (let index: uint32 = 0; index < invocation.quoted; index += 1) {
            const input = quotedInput(context, solution.call.pattern, index, invocation.call, reports);
            if (input === null) {
                return false;
            }
            const node = invocation.quotedArgument(context.bindings, index);
            const named = namedQuote(context, node);
            const given: TypeId | NodeId = named === null ? ungroup(context.bindings.syntax(), node) : named.type;
            if (solution.match(context, input.type, given, node, reports)) {
                continue;
            }
            if (!reports.stopped()) {
                const syntax = context.bindings.syntax();
                const related =
                    solution.conflict() ?? quotedNode(context.bindings, solution.call.callee.declaration, index);
                reports.report(Finding.plain(issueCALL06, syntax.span(node), syntax.span(related)));
            }
            return false;
        }
        return true;
    }

    // The arrows whose bodies can say a type.
    private results(context: Context, solution: Inference): ArrowResults {
        let results = new ArrowResults();
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const site = this.arrow(i);
            if (site === null || written(context, site.arrow, parameterCount(context, site.arrow)) !== null) {
                continue;
            }
            results.add(site, solution.input(i), this.invocation.argument(context.bindings, i));
        }
        return move(results);
    }

    // Rounds of claims until none says a new type. False after a finding.
    private claims(context: mut<Context>, rows: TypedRows, solution: mut<Inference>, reports: mut<Reports>): boolean {
        const node = this.invocation.call;
        const site = context.bindings.syntax().span(node);
        const bounds = solution.call.bounds(context, node, reports);
        if (!solution.refresh(context, site, reports)) {
            return false;
        }
        while (!reports.stopped()) {
            let questions = createList<Question>();
            for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
                const value = this.value(i);
                const type = value === null ? null : rows.expressions.at(value).type;
                if (type !== null) {
                    appendRow(
                        questions,
                        new Question(solution.input(i), type, this.invocation.argument(context.bindings, i)),
                    );
                }
            }
            const fresh = solution.claim(context, move(questions), bounds, node, reports);
            if (fresh === null) {
                return false;
            }
            if (!fresh) {
                return true;
            }
            context.trials.needsClaim = true;
            if (!solution.refresh(context, site, reports)) {
                return false;
            }
            if (
                !this.evidence(context, rows, solution, false, reports) ||
                !this.evidence(context, rows, solution, true, reports)
            ) {
                return false;
            }
            solution.settle(context, reports);
        }
        return false;
    }

    // The number of the remaining arguments says the size of their array.
    private counted(context: mut<Context>, solution: mut<Inference>, reports: mut<Reports>): boolean {
        const id = solution.call.callee.declaration;
        const rest = this.invocation.gathered(context.bindings, id);
        const array = rest === null ? null : solution.call.input(context, rest);
        if (rest === null || array === null || !context.headers.types().kind(array).same(kindArray)) {
            return true;
        }
        const count = countOf(context, this.invocation.count() - rest);
        const call = this.invocation.call;
        const size = context.headers.types().extent(array);
        if (solution.match(context, size, count, call, reports)) {
            return true;
        }
        const syntax = context.bindings.syntax();
        const related = solution.conflict() ?? this.invocation.parameter(context.bindings, id, rest);
        if (!reports.stopped()) {
            reports.report(Finding.plain(issueCALL06, syntax.span(call), syntax.span(related)));
        }
        return false;
    }

    // Whether the array for the remaining arguments has room for them.
    private room(context: mut<Context>, target: DeclaredCall, reports: mut<Reports>): boolean {
        const invocation = this.invocation;
        const rest = invocation.gathered(context.bindings, target.target.declaration);
        if (rest === null) {
            return true;
        }
        const input = target.input(context, rest);
        return gathering(context, invocation.call, input, invocation.count() - rest, reports) !== null;
    }

    private infer(
        context: mut<Context>,
        rows: mut<TypedRows>,
        call: PartialCall,
        reports: mut<Reports>,
    ): DeclaredCall | null {
        let inputs = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            inputs.append(this.invocation.place(context, call, i).type);
        }
        let solution = new Inference(context.headers.types(), call, move(inputs));
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const id = this.value(i);
            if (id !== null && context.headers.types().open(rows.expressions.at(id).type)) {
                const observed = context.observed(rows, id);
                solution.observe(context.headers.editTypes(), i, observed);
            }
        }
        if (!this.evidence(context, rows, solution, false, reports) || !this.counted(context, solution, reports)) {
            return null;
        }
        if (!this.evidence(context, rows, solution, true, reports) || !this.quoted(context, solution, reports)) {
            return null;
        }
        solution.settle(context, reports);
        if (call.claims && !this.claims(context, rows, solution, reports)) {
            return null;
        }
        let results = this.results(context, solution);
        if (!results.solve(context, rows, solution, reports) || !this.defaults(context, solution, reports)) {
            return null;
        }
        solution.settle(context, reports);
        if (reports.stopped() || !results.solve(context, rows, solution, reports)) {
            return null;
        }
        // A defaulted literal can supply the last missing operand.
        if (call.claims && !this.claims(context, rows, solution, reports)) {
            return null;
        }
        const selected = solution.complete(context, rows, this.invocation.call, reports);
        if (selected === null) {
            return null;
        }
        const type = context.headers.types().resultType(selected.header.signature);
        return new DeclaredCall(selected, type, call.receiver);
    }

    private fitted(
        context: mut<Context>,
        rows: mut<TypedRows>,
        input: LiteralInput,
        reports: mut<Reports>,
    ): ExpressionId | null {
        if (!reports.admitWork(chargeExpression, 1, context.bindings.syntax().span(input.node))) {
            return null;
        }
        return input.fit(context, rows, reports);
    }

    // The types that the arguments have for this candidate. An arrow has a signature. Its body matters only for the arms of a union.
    offer(
        context: mut<Context>,
        rows: mut<TypedRows>,
        candidate: PartialCall | DeclaredCall,
        offered: mut<TypeList>,
        reports: mut<Reports>,
    ): DeclaredCall | null {
        const target = is<PartialCall>(candidate) ? this.infer(context, rows, candidate, reports) : candidate;
        if (target === null || !this.room(context, target, reports)) {
            return null;
        }
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const operand = this.operand(i);
            if (is<ArrowSite>(operand)) {
                const input = this.invocation.place(context, target, i).type;
                const type = operand.signature(context, rows, input, reports);
                if (!is<Id<TypeRow>>(type)) {
                    return null;
                }
                offered.append(type);
                continue;
            }
            // Its elements are compared later, each for itself.
            if (is<ArrayOperand>(operand)) {
                offered.append(this.invocation.place(context, target, i).type);
                continue;
            }
            let id = is<WrittenNumber>(operand) ? null : operand;
            if (is<WrittenNumber>(operand)) {
                const input = new LiteralInput(
                    this.invocation.argument(context.bindings, i),
                    this.invocation.place(context, target, i),
                    operand,
                );
                id = this.fitted(context, rows, input, reports);
            }
            if (id === null) {
                return null;
            }
            const value = rows.expressions.at(id);
            if (is<Faulty>(value.meaning)) {
                return null;
            }
            offered.append(value.type);
        }
        return target;
    }

    // The call with all its type arguments.
    settle(
        context: mut<Context>,
        rows: mut<TypedRows>,
        candidate: PartialCall | DeclaredCall,
        reports: mut<Reports>,
    ): DeclaredCall | null {
        return is<PartialCall>(candidate) ? this.infer(context, rows, candidate, reports) : candidate;
    }

    // The arguments that are array literals and have waited. The first one belongs to the last of them.
    arrayCount(): uint32 {
        return rowCount(this.arrays);
    }

    // The place in the call of the array with this number.
    placeOf(array: uint32): uint32 {
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const listed = this.listed(i);
            if (listed !== null && listed.position === array) {
                return i;
            }
        }
        throw new Error("Missing argument of an array literal");
    }

    // An element that was typed while its literal waited.
    typed(node: NodeId): ExpressionId | null {
        const known = this.elements.lookup(node.position, 0);
        return known === null ? null : new Id<TypedExpression>(known);
    }

    // Gives every argument its value. The last one comes first in `given`. `made` has the arrays by their numbers.
    solve(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: DeclaredCall,
        made: IdList<TypedExpression>,
        reports: mut<Reports>,
    ): IdList<TypedExpression> | null {
        let given = new IdList<TypedExpression>();
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const operand = this.operand(i);
            const input = this.invocation.place(context, target, i);
            let id: ExpressionId | null = null;
            if (is<ArrowSite>(operand)) {
                id = operand.check(context, rows, input.type, reports);
            } else if (is<WrittenNumber>(operand)) {
                const literal = new LiteralInput(this.invocation.argument(context.bindings, i), input, operand);
                id = this.fitted(context, rows, literal, reports);
            } else if (is<ArrayOperand>(operand)) {
                id = made.at(operand.position);
            } else {
                id = operand;
            }
            if (id === null || reports.stopped()) {
                return null;
            }
            given.append(id);
        }
        given.reverse();
        return move(given);
    }
}
