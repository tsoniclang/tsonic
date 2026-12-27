import type { OperationId } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { is, move, type mut, type owned, type uint32 } from "@platform/core";
import { runtimeUnreached } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { AbsentLiteral } from "../../tree/literal.js";
import { Assign, Evaluate, type Statement, Variable } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { branch, choice } from "./control.js";
import { type ExpressionId, invoke0, invoke1, reference, take, temporaryName, typeValue } from "../frame/expression.js";
import { behind, type Frame, holding, literal, Open } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { typedAs } from "../values/number.js";

// A block that is complete: its statements, the value that a branch ends with, and how many expressions are inside each other
// in it.
export class Part {
    statements: IdList<Statement>;
    readonly value: Open | null;
    readonly height: uint32;

    constructor(statements: owned<IdList<Statement>>, value: Open | null, height: uint32) {
        this.statements = move(statements);
        this.value = value;
        this.height = height;
    }
}

// Keep the yes arm while walking the next test without recursing.
export class Arm {
    readonly id: OperationId;
    readonly test: ExpressionId;
    readonly height: uint32;
    readonly no: Block;
    yes: Part;

    constructor(id: OperationId, test: ExpressionId, height: uint32, no: Block, yes: owned<Part>) {
        this.id = id;
        this.test = test;
        this.height = height;
        this.no = no;
        this.yes = move(yes);
    }
}

// Mojo needs a nonreturning statement even for an impossible edge.
export function unreached(frame: mut<Frame>): void {
    const binding = frame.link.runtime(runtimeUnreached);
    const callee = reference(frame.link.tree, binding);
    const call = invoke0(frame.link.tree, callee);
    frame.statement(new Evaluate(call, true));
}

// The block that ends here.
export function ended(frame: mut<Frame>): Part {
    const value = frame.pending() === 0 ? null : frame.pop();
    const height = frame.height;
    const statements = frame.leave();
    return new Part(move(statements), value, height);
}

export function goOn(frame: mut<Frame>, part: Part): void {
    for (let position: uint32 = 0; position < part.statements.count(); position += 1) frame.include(part.statements.at(position));
    const value = part.value;
    if (value !== null) frame.push(value);
}

// A branch with the values of its sides. If only one side has a value, the other one leaves, and this one goes on without a block.
export function merge(frame: mut<Frame>, test: ExpressionId, before: uint32, yes: mut<Part>, no: mut<Part>): void {
    const first = yes.value;
    const second = no.value;
    if (first === null && second === null) return branch(frame, test, yes.statements, no.statements);
    frame.height = before > yes.height ? before : yes.height;
    if (no.height > frame.height) frame.height = no.height;
    if (first === null) {
        branch(frame, test, yes.statements, new IdList<Statement>());
        return goOn(frame, no);
    }
    if (second === null) {
        branch(frame, test, new IdList<Statement>(), no.statements);
        return goOn(frame, yes);
    }
    const left = holding(frame.link, first.value, first.held);
    const right = holding(frame.link, second.value, first.held);
    if (yes.statements.count() === 0 && no.statements.count() === 0) {
        const both = literal(frame.link.tree, left) && literal(frame.link.tree, right);
        const typed = both ? typedAs(frame.link, first.type, left) : left;
        const value = missing(frame.link, first.type, typed);
        const other = missing(frame.link, first.type, right);
        const result = choice(frame.link.tree, test, value, other);
        const place = behind(frame.link.tree, result, first.held);
        return frame.push(new Open(place, first.type, first.held, false, first.moves));
    }
    const binding = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(binding, first.type, null));
    const target = reference(frame.link.tree, binding);
    const one = handed(frame.link.tree, first, left);
    yes.statements.append(frame.link.tree.addStatement(new Assign(target, one)));
    const other = handed(frame.link.tree, second, right);
    no.statements.append(frame.link.tree.addStatement(new Assign(target, other)));
    branch(frame, test, yes.statements, no.statements);
    const place = behind(frame.link.tree, target, first.held);
    frame.push(new Open(place, first.type, first.held, true, first.moves));
}

// Mojo does not find the type of `x if test else None`.
function missing(link: mut<Link>, type: Id<Type>, value: ExpressionId): ExpressionId {
    if (!is<AbsentLiteral>(link.tree.expressions.at(value))) return value;
    const callee = typeValue(link.tree, type);
    return invoke1(link.tree, callee, value);
}

// A value that got a name goes out of it.
function handed(tree: mut<Tree>, open: Open, value: ExpressionId): ExpressionId {
    return open.moves && temporaryName(tree, value) ? take(tree, value) : value;
}
