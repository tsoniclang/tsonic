import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { releaseQuiet } from "../../signatures/relations/releases.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { fail } from "./exits.js";
import type { Local } from "../rows/locals.js";
import {
    ArrayValue,
    ListSource,
    ListValue,
    RecordSource,
    RecordValue,
    ArrowValue,
    Awaiting,
    Choice,
    DefaultObject,
    DirectCall,
    type ExpressionId,
    FunctionReference,
    type Meaning,
    Present,
    Required,
    ResourceCall,
    Shown,
    Transfer,
    type TypedExpression,
    ValueCall,
    View,
} from "../rows/expressions.js";
import { calledSignature, rights } from "../places/places.js";
import {
    Declaration,
    Evaluation,
    installed,
    Sequence,
    Unpacking,
    UnpackingList,
    type Action,
    type StatementId,
    type TypedStatement,
} from "../rows/statements.js";

// Whether the release of a value of this type can fail. Verify knows the cleanup methods and is more exact.
export function uncertain(context: mut<Context>, type: TypeId): boolean {
    const headers: borrow<Headers> = context.headers;
    return !context.releases.of(headers, context.bindings, type).same(releaseQuiet);
}

// The same for the value of this expression. A function owns what it has taken.
function releases(context: mut<Context>, rows: TypedRows, id: ExpressionId): boolean {
    const value: TypedExpression = rows.expressions.at(id);
    const form = value.meaning;
    if (is<FunctionReference>(form)) {
        return false;
    }
    if (!is<ArrowValue>(form)) {
        return uncertain(context, value.type);
    }
    for (let position: uint32 = 0; position < form.count; position += 1) {
        const place = rows.captured(form, position);
        if (place.access.owned() && uncertain(context, rows.expressions.at(place.source).type)) {
            return true;
        }
    }
    return false;
}

// Whether the expression makes a value that somebody has to take or release.
function makes(context: Context, rows: TypedRows, value: TypedExpression): boolean {
    const form = value.meaning;
    if (is<DirectCall | ValueCall>(form)) {
        return rights(context, rows, value).content.owned();
    }
    if (is<ResourceCall>(form)) {
        return !form.operation.effect.lends;
    }
    if (is<Transfer>(form)) {
        return form.moving;
    }
    return is<ArrayValue | ListValue | RecordValue | ArrowValue | DefaultObject | Awaiting>(form);
}

function takes(rows: TypedRows, first: uint32, position: uint32, taken: mut<PairIndex>): void {
    const id = rows.argument(first, position);
    taken.insert(id.position, 0, 0);
}

// Notes the operands that this expression takes over.
function consume(types: Types, rows: TypedRows, meaning: Meaning, taken: mut<PairIndex>): void {
    if (is<DirectCall | ValueCall>(meaning)) {
        const signature = calledSignature(rows, meaning);
        const first = is<DirectCall>(meaning) ? meaning.first : meaning.first;
        const count = is<DirectCall>(meaning) ? meaning.count : meaning.count;
        // The signature omits the receiver. Its mode belongs to the
        // selected method, and a taken receiver ends with the callee.
        const inputs = types.parameterCount(signature);
        if (is<DirectCall>(meaning) && count > inputs) {
            const receiver = meaning.target.header.receiver;
            if (receiver !== null && receiver.owned()) {
                takes(rows, first, 0, taken);
            }
        }
        for (let position: uint32 = 0; position < inputs; position += 1) {
            if (types.parameterAccess(signature, position).owned()) {
                takes(rows, first, position + count - inputs, taken);
            }
        }
    } else if (is<ResourceCall>(meaning)) {
        for (let position: uint32 = 0; position < meaning.count; position += 1) {
            if (meaning.operation.inputs.at(position).owned()) {
                takes(rows, meaning.first, position, taken);
            }
        }
    } else if (is<ArrayValue>(meaning) && !meaning.fill) {
        for (let position: uint32 = 0; position < meaning.count; position += 1) {
            takes(rows, meaning.first, position, taken);
        }
    } else if (is<ListValue>(meaning)) {
        for (let position: uint32 = 0; position < meaning.count; position += 1) {
            takes(rows, meaning.first, position, taken);
        }
    } else if (is<ListSource>(meaning)) {
        taken.insert(meaning.list.position, 0, 0);
    } else if (is<RecordValue>(meaning)) {
        for (let position: uint32 = 0; position < meaning.count; position += 1) {
            const part = rows.part(meaning, position);
            taken.insert(part.value.position, 0, 0);
        }
    } else if (is<RecordSource>(meaning)) {
        if (!meaning.lent) {
            taken.insert(meaning.value.position, 0, 0);
        }
    } else if (is<Awaiting>(meaning)) {
        taken.insert(meaning.task.position, 0, 0);
    }
}

// The value of this expression is that of its operands.
function pass(meaning: Meaning, taken: mut<PairIndex>): void {
    if (is<Choice>(meaning)) {
        taken.insert(meaning.yes.position, 0, 0);
        taken.insert(meaning.no.position, 0, 0);
    } else if (is<Shown>(meaning)) {
        taken.insert(meaning.source.position, 0, 0);
    } else if (is<View>(meaning)) {
        taken.insert(meaning.base.position, 0, 0);
    } else if (is<Present>(meaning)) {
        taken.insert(meaning.source.position, 0, 0);
    }
}

// Whether a temporary of the expressions from `first` on has a release that can fail. The statement takes the value of `root`.
export function leaves(context: mut<Context>, rows: TypedRows, first: uint32, root: ExpressionId | null): boolean {
    let taken = new PairIndex();
    if (root !== null) {
        taken.insert(root.position, 0, 0);
    }
    let end = rows.expressions.count();
    while (end > first) {
        end -= 1;
        const id = new Id<TypedExpression>(end);
        const value: TypedExpression = rows.expressions.at(id);
        const form = value.meaning;
        if (is<Required>(form)) {
            end = form.first;
            continue;
        }
        if (is<RecordSource>(form) && form.leaves) {
            return true;
        }
        if (taken.lookup(end, 0) !== null) {
            pass(form, taken);
        } else if (makes(context, rows, value) && releases(context, rows, id)) {
            return true;
        }
        consume(context.headers.types(), rows, form, taken);
    }
    return false;
}

// Whether the release of one of these locals can fail.
function some(context: mut<Context>, rows: TypedRows, first: uint32, count: uint32): boolean {
    for (let position: uint32 = 0; position < count; position += 1) {
        const local = rows.locals.at(new Id<Local>(first + position));
        if (local.content.owned() && uncertain(context, local.type)) {
            return true;
        }
    }
    return false;
}

// Whether a name of the pattern holds something whose release can fail.
function passesOn(rows: TypedRows, pattern: Sequence): boolean {
    for (let position: uint32 = 0; position < pattern.count; position += 1) {
        const id = rows.child(pattern, position);
        const action = rows.statements.at(id).action;
        if (rows.holds(id) && is<Declaration>(action) && rows.locals.at(action.local).name !== null) {
            return true;
        }
    }
    return false;
}

// Whether the statement leaves something in its scope whose release can fail.
export function holds(context: mut<Context>, rows: TypedRows, action: Action): boolean {
    if (is<Sequence>(action)) {
        return action.open && passesOn(rows, action);
    }
    if (is<Unpacking>(action)) {
        return some(context, rows, action.first, action.count);
    }
    if (is<UnpackingList>(action)) {
        return some(context, rows, action.first, action.filled());
    }
    if (!is<Declaration>(action)) {
        return false;
    }
    const local = rows.locals.at(action.local);
    if (!local.content.owned()) {
        return false;
    }
    const initializer = action.initializer;
    return initializer !== null && !local.mutable
        ? releases(context, rows, initializer)
        : uncertain(context, local.type);
}

// What the statement releases at its end, and what it leaves to its scope.
export function release(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: StatementId,
    first: uint32,
    reports: mut<Reports>,
): void {
    const row: TypedStatement = rows.statements.at(id);
    const action = row.action;
    const root = installed(action);
    if (is<Sequence>(action) && holds(context, rows, action)) {
        rows.hold(id);
        context.exits.hold();
    }
    if (root === null) {
        return;
    }
    const taken = is<Evaluation>(action) ? null : root;
    const temporary = leaves(context, rows, first, taken);
    if (temporary) {
        rows.leak(id);
    }
    if (temporary || rows.renews(id)) {
        const site = context.bindings.syntax().span(row.node);
        fail(context, site, reports);
    }
    if (!holds(context, rows, action)) {
        return;
    }
    rows.hold(id);
    context.exits.hold();
}

// The value of this expression goes on, but its temporaries end here.
export function ended(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    first: uint32,
    reports: mut<Reports>,
): void {
    if (!leaves(context, rows, first, id)) {
        return;
    }
    rows.fail(id);
    const site = context.bindings.syntax().span(rows.expressions.at(id).node);
    fail(context, site, reports);
}
