import { Id } from "../../base/identity/id.js";
import { requiredHeader } from "../inference/interfaces.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { move, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { OpenOperation } from "../../types/builtins/open-numbers.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { ownedPassing, type PassingMode, readPassing, type TypeRow } from "../../types/rows/type-rows.js";
import { join } from "../branches/joining.js";
import type { Context } from "../context/context.js";
import { Callee, projectMember } from "../inputs/callee.js";
import { rights } from "../places/places.js";
import type { TypedRows } from "../rows/body.js";
import {
    Building,
    Calculation,
    DirectCall,
    Element,
    type ExpressionId,
    OpenCalculation,
    Projection,
    Read,
    Tested,
    Transfer,
    type TypedExpression,
    View,
} from "../rows/expressions.js";
import { FieldAt } from "../rows/field-rows.js";
import { Local } from "../rows/locals.js";
import {
    assigned,
    Branch,
    Combine,
    Declaration,
    Extend,
    type Sequence,
    Settling,
    Store,
    type TypedStatement,
    Update,
} from "../rows/statements.js";
import type { Selected } from "../rows/targets.js";
import { absenceTest } from "../values/patterns.js";

// Apply the partner proved at declaration time in the same binder environment.
function reading(context: mut<Context>, node: NodeId, target: Selected, reports: mut<Reports>): Selected | null {
    const method = context.headers.readOperator(target.declaration);
    if (method === null) {
        throw new Error("Missing read projection");
    }
    const row = context.headers.at(method);
    if (!is<CallableHeader>(row)) {
        throw new Error("Expected a projection method");
    }
    const head = target.bound;
    const owner = target.owner;
    let callee = new Callee(method, owner, row, null, null);
    if (is<Id<TypeRow>>(head) && owner !== null) {
        const requirement = projectMember(context, owner, head, method, reports);
        if (requirement === null) {
            return null;
        }
        callee = new Callee(method, owner, requiredHeader(context, requirement, row), head, null);
    }
    let argumentsList = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < target.actuals.count; i += 1) {
        argumentsList.append(context.headers.types().argument(target.actuals, i));
    }
    return callee.apply(context, node, argumentsList, null, reports);
}

class Preparation {
    statements: IdList<TypedStatement>;

    constructor() {
        this.statements = new IdList<TypedStatement>();
    }

    save(
        this: mut<Preparation>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        mode: PassingMode,
        reserve: ExpressionId | null,
    ): ExpressionId {
        const row: TypedExpression = rows.expressions.at(id);
        const local = rows.locals.hide(new Local(row.node, null, row.type, mode, reserve === null));
        this.statements.append(rows.statement(row.node, new Declaration(local, id, reserve)));
        return rows.expression(row.node, row.type, new Read(local));
    }

    // A computed key is evaluated once. Copy a small key and keep a loan for a noncopyable place.
    key(
        this: mut<Preparation>,
        context: Context,
        rows: mut<TypedRows>,
        id: ExpressionId,
        reserve: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId {
        const value: TypedExpression = rows.expressions.at(id);
        const form = value.meaning;
        const access = rights(context, rows, value);
        const place = is<Read | Projection | Element | View>(form) || !access.content.owned();
        const copy =
            place &&
            supportsCopy(
                context.headers.types(),
                context.observed(rows, id),
                implicitCopy,
                reports,
                context.bindings.syntax().span(value.node),
            );
        return this.save(rows, id, place && !copy ? readPassing : ownedPassing, reserve);
    }
}

function path(
    rows: mut<TypedRows>,
    id: ExpressionId,
    base: ExpressionId,
    key: ExpressionId | null,
    method: Selected | null,
): ExpressionId {
    const row: TypedExpression = rows.expressions.at(id);
    const part = row.meaning;
    let next: ExpressionId;
    if (is<DirectCall>(part)) {
        let args = new IdList<TypedExpression>();
        if (key !== null) {
            args.append(key);
        }
        const call = rows.call(method ?? part.target, base, args, null, part.acknowledged);
        next = rows.expression(row.node, row.type, move(call));
    } else if (is<Projection>(part)) {
        const at = new FieldAt(part.field, part.position, part.name);
        next = rows.expression(row.node, row.type, new Projection(base, at, part.shared, part.rights));
    } else if (is<Element>(part) && key !== null) {
        next = rows.expression(row.node, row.type, new Element(base, key, part.known, part.bound, part.rights));
    } else if (is<View>(part)) {
        next = rows.expression(row.node, row.type, new View(base, part.payload, part.rights));
    } else {
        throw new Error("Expected a projected place");
    }
    if (rows.acknowledged(id)) {
        rows.acknowledge(next);
    }
    if (rows.copies(id)) {
        rows.copy(next);
    }
    return next;
}

// The value to install. The read side and the writing side share only the saved receiver and keys.
function replacement(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    action: Store | Settling | Update | Extend | Combine,
    old: ExpressionId,
): ExpressionId {
    if (is<Store>(action)) {
        return action.value;
    }
    if (is<Settling>(action)) {
        return action.store.value;
    }
    if (is<Extend>(action)) {
        return join(context, rows, node, old, action.value);
    }
    if (is<Update>(action)) {
        const type = rows.expressions.at(old).type;
        const operation = action.operation;
        return is<OpenOperation>(operation)
            ? rows.expression(node, type, new OpenCalculation(operation, old, action.value, action.fails))
            : rows.expression(node, type, new Calculation(operation, old, action.value, action.fails));
    }
    const row: TypedExpression = rows.expressions.at(action.call);
    const call = row.meaning;
    if (!is<DirectCall>(call)) {
        throw new Error("Missing compound operator");
    }
    let args = new IdList<TypedExpression>();
    args.append(old);
    for (let i: uint32 = 1; i < call.count; i += 1) {
        args.append(rows.argument(call.first, i));
    }
    const selected = rows.call(call.target, null, args, call.quotes, call.acknowledged);
    return rows.expression(row.node, row.type, move(selected));
}

// Collect from the leaf so a built-in destination stays on its normal path.
function receiver(
    context: Context,
    rows: TypedRows,
    target: ExpressionId,
    parts: mut<IdList<TypedExpression>>,
): ExpressionId | null {
    let current = target;
    let projected = false;
    while (true) {
        const part = rows.expressions.at(current).meaning;
        if (is<Projection>(part)) {
            parts.append(current);
            current = part.base;
        } else if (is<Element>(part)) {
            parts.append(current);
            current = part.base;
        } else if (is<View>(part)) {
            parts.append(current);
            current = part.base;
        } else if (is<DirectCall>(part) && context.headers.readOperator(part.target.declaration) !== null) {
            projected = true;
            parts.append(current);
            current = rows.argument(part.first, 0);
        } else {
            break;
        }
    }
    return projected ? current : null;
}

export function projectedWrite(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    action: Store | Settling | Update | Extend | Combine,
    reports: mut<Reports>,
): Store | Settling | Update | Extend | Combine | Sequence | null {
    const target = assigned(action);
    let parts = new IdList<TypedExpression>();
    const base = receiver(context, rows, target, parts);
    if (base === null) {
        return action;
    }
    let current: ExpressionId = base;
    let steps = new Preparation();
    const root: TypedExpression = rows.expressions.at(current);
    if (!is<Read | Building>(root.meaning)) {
        const mode = rights(context, rows, root).content;
        current = steps.save(rows, current, mode, null);
    }
    let reserve = current;
    let stable = true;
    let old = current;
    let write = current;
    const update = !is<Store>(action);
    let prefix = true;
    for (let i = parts.count(); i > 0; i -= 1) {
        const id = parts.at(i - 1);
        const row: TypedExpression = rows.expressions.at(id);
        const part = row.meaning;
        const index = is<Element>(part)
            ? part.index
            : is<DirectCall>(part) && part.count === 2
              ? rows.argument(part.first, 1)
              : null;
        const saved = index === null ? null : steps.key(context, rows, index, reserve, reports);
        if (reports.stopped()) {
            return null;
        }
        write = path(rows, id, write, saved, null);
        if (is<DirectCall>(part)) {
            prefix = false;
            stable = false;
            if (update) {
                const method = reading(context, row.node, part.target, reports);
                if (method === null) {
                    return null;
                }
                old = path(rows, id, old, saved, method);
            }
        } else {
            if (is<Element>(part)) {
                stable = false;
            }
            if (stable) {
                reserve = write;
            }
            if (prefix || update) {
                old = path(rows, id, old, saved, null);
            }
        }
        // Finish the receiver before later keys. Beyond the first operator
        // only an update walks the read path. The store uses the saved keys.
        if (i > 1 && (prefix || update) && is<Element | DirectCall>(part)) {
            old = steps.save(rows, old, readPassing, reserve);
        }
    }
    if (rows.replaces(target)) {
        rows.replace(write);
    }
    let storing = new Preparation();
    const value = replacement(context, rows, node, action, old);
    const row: TypedExpression = rows.expressions.at(value);
    const saved = storing.save(rows, value, ownedPassing, reserve);
    const moved = rows.expression(row.node, row.type, new Transfer(saved, true));
    const view = is<Store>(action) ? action.view : is<Settling>(action) ? action.store.view : null;
    storing.statements.append(rows.statement(node, new Store(write, moved, view)));
    const body = rows.sequence(storing.statements);
    if (is<Settling>(action)) {
        const test: TypedExpression = rows.expressions.at(action.test);
        // A branch consumes its test. Only a coalescing expression retains the operand.
        const absent = is<Tested>(test.meaning);
        const condition = absent ? absenceTest(context, rows, test.node, old, reports) : old;
        if (condition === null) {
            return null;
        }
        const branch = rows.statement(node, body);
        if (absent || action.when) {
            steps.statements.append(rows.statement(node, new Branch(condition, branch, null)));
        } else {
            const skip = rows.sequence(new IdList<TypedStatement>());
            const empty = rows.statement(node, skip);
            steps.statements.append(rows.statement(node, new Branch(condition, empty, branch)));
        }
    } else if (steps.statements.count() === 0) {
        return body;
    } else {
        steps.statements.append(rows.statement(node, body));
    }
    return rows.sequence(steps.statements);
}
