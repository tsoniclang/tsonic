import { numericChoices } from "../../types/formation/scalar-choices.js";
// Whether a call could mean something that the target has left out. It only ever refuses a call. The choice between the
// given overloads does not know what is missing.
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueLINK10 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration } from "../../names/declarations/declaration.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { AliasHeader } from "../../signatures/types/publication.js";
import {
    type InputForm,
    inputFunction,
    inputList,
    inputNull,
    inputNumber,
    inputObject,
    inputText,
    inputTruth,
    type Omission,
    type OmittedInput,
} from "../../source/items.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    kindAbsence,
    kindApplication,
    kindBoolean,
    kindCallable,
    kindNever,
    kindString,
    kindUnion,
    kindVariable,
    hasElements,
} from "../../types/domains/domains.js";
import { accepts } from "../../types/relations/relations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import { asked } from "../collections/arrays.js";
import type { TypedRows } from "../rows/body.js";
import type { Brackets } from "../collections/brackets.js";
import type { Context } from "../context/context.js";
import { Choice, type ExpressionId, type TypedExpression, Undecided } from "../rows/expressions.js";
import { converts } from "../inference/interfaces.js";
import type { LeftOut } from "../inference/overloads.js";
import { allows } from "./externals.js";
import type { Value } from "../rows/known.js";
import { fitNumber } from "../values/literals.js";
import type { Solution } from "./solutions.js";

// Null for a type that can still be everything.
function kindOf(context: Context, type: TypeId): InputForm | null {
    const types = context.headers.types();
    const kind = types.kind(type);
    if (numericChoices(types, context.declared(type), false) !== null) {
        return inputNumber;
    }
    if (types.open(type) || kind.same(kindVariable) || kind.same(kindApplication) || kind.same(kindNever)) {
        return null;
    }
    if (kind.same(kindString)) {
        return inputText;
    }
    if (kind.same(kindBoolean)) {
        return inputTruth;
    }
    if (hasElements(kind)) {
        return inputList;
    }
    if (kind.same(kindCallable)) {
        return inputFunction;
    }
    return kind.same(kindAbsence) ? inputNull : inputObject;
}

class Question {
    private readonly input: OmittedInput;
    // The type of the input, if it has one in the language.
    private readonly type: TypeId | null;

    constructor(input: owned<OmittedInput>, type: TypeId | null) {
        this.input = move(input);
        this.type = type;
    }

    private listed(kind: InputForm | null): boolean {
        if (kind === null) {
            return true;
        }
        for (let slot: uint32 = 0; slot < this.input.kindCount(); slot += 1) {
            if (this.input.kind(slot).same(kind)) {
                return true;
            }
        }
        return false;
    }

    // Whether the input takes something of this kind that has no type yet: a written number or an arrow.
    waiting(context: Context, kind: InputForm): boolean {
        const types = context.headers.types();
        const type = this.type;
        if (type === null) {
            return this.input.kindCount() === 0 || this.listed(kind);
        }
        const count: uint32 = types.kind(type).same(kindUnion) ? types.alternativeCount(type) : 1;
        for (let arm: uint32 = 0; arm < count; arm += 1) {
            const own = kindOf(context, types.kind(type).same(kindUnion) ? types.alternative(type, arm) : type);
            if (own === null || own.same(kind)) {
                return !types.kind(type).same(kindNever);
            }
        }
        return false;
    }

    // Whether an array or a list in it takes the elements of a literal.
    lists(context: mut<Context>, rows: TypedRows, array: Brackets, reports: mut<Reports>): boolean {
        const types = context.headers.types();
        const type = this.type;
        if (!this.waiting(context, inputList)) {
            return false;
        }
        if (type === null || types.open(type) || asked(types, type) === null) {
            return true;
        }
        let grades = new Uint32Vector(0xffff_ffff);
        return array.fits(context, rows, type, grades, reports);
    }

    private arm(context: mut<Context>, type: TypeId, node: NodeId, reports: mut<Reports>): boolean {
        const types = context.headers.types();
        const wanted = this.type;
        if (wanted === null) {
            return this.input.kindCount() === 0 || this.listed(kindOf(context, type));
        }
        if (types.kind(wanted).same(kindNever)) {
            return false;
        }
        if (types.open(type) || types.open(wanted)) {
            return true;
        }
        const site = context.bindings.syntax().span(node);
        const subject = context.declared(type);
        return accepts(types, wanted, type, reports, site) || converts(context, wanted, subject, node, reports);
    }

    // Whether some arm of the argument fits. Only an argument without such an arm rules the input out.
    takes(context: mut<Context>, rows: TypedRows, id: ExpressionId, reports: mut<Reports>): boolean {
        let pending = new IdList<TypedExpression>();
        pending.append(id);
        while (pending.count() !== 0) {
            const value: TypedExpression = rows.expressions.at(pending.pop());
            const form = value.meaning;
            if (is<Choice | Undecided>(form)) {
                pending.append(is<Choice>(form) ? form.no : form.no);
                pending.append(is<Choice>(form) ? form.yes : form.yes);
                continue;
            }
            const union = context.headers.types().kind(value.type).same(kindUnion);
            const count: uint32 = union ? context.headers.types().alternativeCount(value.type) : 1;
            for (let arm: uint32 = 0; arm < count; arm += 1) {
                const type = union ? context.headers.types().alternative(value.type, arm) : value.type;
                if (this.arm(context, type, value.node, reports) || reports.stopped()) {
                    return true;
                }
            }
        }
        return false;
    }

    // A value not yet known cannot rule out an omitted input.
    excludes(value: Value): boolean {
        if (this.input.valueCount() === 0 || value === null) {
            return false;
        }
        for (let slot: uint32 = 0; slot < this.input.valueCount(); slot += 1) {
            if (allows(this.input.value(slot), value)) {
                return false;
            }
        }
        return true;
    }

    // A literal awaiting its parameter has no type until tried against the omitted signature.
    literal(context: Context, site: NodeId, reports: mut<Reports>): boolean {
        const type = this.type;
        if (type === null || this.input.valueCount() === 0) {
            return true;
        }
        const mark = reports.beginTrial();
        const fitted = fitNumber(context, site, type, reports, false);
        reports.discardTrial(mark);
        return !is<Scalar>(fitted) || !this.excludes(fitted);
    }
}

function typeOf(context: Context, input: OmittedInput): TypeId | null {
    const alias = input.alias;
    if (alias === null) {
        return null;
    }
    const header = context.headers.at(new Id<Declaration>(context.bindings.syntax().items.definition(alias)));
    return is<AliasHeader>(header) ? header.target : null;
}

function possible(
    context: mut<Context>,
    rows: TypedRows,
    inputs: Solution,
    position: uint32,
    reports: mut<Reports>,
): boolean {
    const omission: borrow<Omission> = context.bindings.syntax().items.omission(position);
    const count = omission.count;
    const known = omission.inputCount();
    if (count !== null && count !== inputs.invocation.inputs.count) {
        return false;
    }
    for (let slot: uint32 = 0; slot < known; slot += 1) {
        const input = context.bindings.syntax().items.omission(position).input(slot).copied();
        const place = inputs.invocation.signed(context.bindings, input.position);
        // An arrow for an `ast` parameter.
        if (place === null) {
            continue;
        }
        const type = typeOf(context, input);
        const question = new Question(move(input), type);
        const value = inputs.value(place);
        const listed = inputs.listed(place);
        if (listed !== null) {
            if (!question.lists(context, rows, inputs.array(listed), reports)) {
                return false;
            }
        } else if (value === null) {
            const number = inputs.number(place);
            const kind = number === null ? inputFunction : inputNumber;
            if (!question.waiting(context, kind)) {
                return false;
            }
            if (
                number !== null &&
                !question.literal(context, inputs.invocation.argument(context.bindings, place), reports)
            ) {
                return false;
            }
        } else if (
            question.excludes(rows.known.written(rows.expressions, value)) ||
            !question.takes(context, rows, value, reports)
        ) {
            return false;
        }
    }
    return true;
}

// The finding for the first omission that the arguments do not rule out.
export function omitted(
    context: mut<Context>,
    rows: TypedRows,
    inputs: Solution,
    missing: LeftOut,
    reports: mut<Reports>,
): Finding | null {
    return (
        listed(context, rows, inputs, missing.first, reports) ?? listed(context, rows, inputs, missing.second, reports)
    );
}

function listed(
    context: mut<Context>,
    rows: TypedRows,
    inputs: Solution,
    first: uint32 | null,
    reports: mut<Reports>,
): Finding | null {
    let next = first;
    while (next !== null) {
        if (possible(context, rows, inputs, next, reports)) {
            const syntax = context.bindings.syntax();
            const omission = syntax.items.omission(next);
            const site = syntax.span(inputs.invocation.call);
            return Finding.unavailable(issueLINK10, site, omission.name, omission.reason);
        }
        next = context.bindings.syntax().items.another(next);
    }
    return null;
}
