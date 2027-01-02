// The step of a struct whose values can contain such values again: what the traversal of the runtime does at one value.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Cleanup, type Field } from "@core/storage/layout";
import { is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { dispatched, tagged } from "../../layout/union.js";
import { runtimeFailure, runtimePlaceat, runtimeReleases } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicSelf } from "../../tree/intrinsic.js";
import { Method } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Inferred, type Statement } from "../../tree/statement.js";
import { conventionChange, conventionRead, Outcome, Parameter, type TypeParameter } from "../../tree/type.js";
import { applied } from "../adapters/apply.js";
import { hidden } from "../adapters/hidden.js";
import { binary, type ExpressionId, integer, invoke, member, method1, reference, shown } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { armBranch } from "../types/variant.js";
import { runtime1 } from "../types/typing.js";
import { itemName } from "../values/fields.js";
import { callerVariable, hooked } from "./ending.js";

export class Step {
    link: mut<Link>;
    readonly type: TypeId;
    // The value, the traversal, and the executor of the caller or NoneType().
    readonly value: Id<Binding>;
    readonly releases: Id<Binding>;
    readonly caller: Id<Binding>;

    constructor(link: mut<Link>, type: TypeId) {
        this.value = link.tree.bindings.add(new Binding("value"));
        this.releases = link.tree.bindings.add(new Binding("releases"));
        this.caller = link.tree.bindings.add(new Binding("caller"));
        this.link = link;
        this.type = type;
    }

    part(this: mut<Step>, name: string): ExpressionId {
        const value = reference(this.link.tree, this.value);
        return member(this.link.tree, value, name);
    }

    loop(this: mut<Step>): ExpressionId {
        return reference(this.link.tree, this.caller);
    }

    call(this: mut<Step>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
        statements.append(this.link.tree.addStatement(new Evaluate(value, true)));
    }

    // releases.end(place, caller)
    end(this: mut<Step>, statements: mut<IdList<Statement>>, place: ExpressionId): void {
        const list = reference(this.link.tree, this.releases);
        const callee = member(this.link.tree, list, "end");
        let inputs = new IdList<Expression>();
        inputs.append(place);
        inputs.append(this.loop());
        const call = invoke(this.link.tree, callee, inputs);
        this.call(statements, call);
    }

    // releases.free(object)
    free(this: mut<Step>, statements: mut<IdList<Statement>>, object: ExpressionId): void {
        const list = reference(this.link.tree, this.releases);
        const call = method1(this.link.tree, list, "free", object);
        this.call(statements, call);
    }
}

// The work of a step, one block after the other. What a block adds to the traversal ends before the next block runs.
export class Blocks {
    private rows: List<Block>;
    private open: IdList<Statement>;

    constructor() {
        this.rows = createList<Block>();
        this.open = new IdList<Statement>();
    }

    current(): mut<IdList<Statement>, this> {
        return this.open;
    }

    close(this: mut<Blocks>, link: mut<Link>): void {
        if (this.open.count() !== 0) {
            appendRow(this.rows, link.tree.block(this.open));
            this.open.clear();
        }
    }

    // if releases.part == 0: releases.again(1); … else: …
    finish(this: mut<Blocks>, step: mut<Step>): IdList<Statement> {
        this.close(step.link);
        let rest: Block | null = null;
        for (let position = rowCount(this.rows); position > 0; position -= 1) {
            const block = rowAt(this.rows, position - 1);
            const after = rest;
            if (after === null) {
                rest = block;
                continue;
            }
            let statements = new IdList<Statement>();
            const list = reference(step.link.tree, step.releases);
            const next = integer(step.link.tree, position);
            const again = method1(step.link.tree, list, "again", next);
            step.call(statements, again);
            for (let row: uint32 = 0; row < block.count; row += 1) {
                statements.append(step.link.tree.statementId(block, row));
            }
            const yes = step.link.tree.block(statements);
            const other = reference(step.link.tree, step.releases);
            const part = member(step.link.tree, other, "part");
            const number = integer(step.link.tree, position - 1);
            const test = binary(step.link.tree, operatorEqual, part, number);
            let outer = new IdList<Statement>();
            outer.append(step.link.tree.addStatement(new If(test, yes, after)));
            rest = step.link.tree.block(outer);
        }
        let result = new IdList<Statement>();
        for (let row: uint32 = 0; rest !== null && row < rest.count; row += 1) {
            result.append(step.link.tree.statementId(rest, row));
        }
        return move(result);
    }
}

// The parts of a class or a record: the hook, then each planned field, the last one first. The fields that Mojo would end by
// itself end before the first planned one.
function parts(step: mut<Step>): IdList<Statement> {
    let blocks = new Blocks();
    const layout = step.link.layout;
    const cleanup = step.link.program.types.open(step.type) ? null : step.link.program.cleanup(step.type);
    const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
    if (hook !== null && step.link.names.reached(hook)) {
        const value = reference(step.link.tree, step.value);
        const caller = step.loop();
        const call = hooked(step.link, hook, value, caller);
        step.call(blocks.current(), call);
        blocks.close(step.link);
    }
    for (let i: uint32 = 0; i < layout.fields.count(step.type); i += 1) {
        const inside = layout.fields.declared(step.type, i);
        if (owned(step, i) && !plainType(step.link.program, inside) && !layout.ended(inside)) {
            const place = field(step, i);
            step.end(blocks.current(), place);
        }
    }
    for (let i = layout.fields.count(step.type); i > 0; i -= 1) {
        const inside = layout.fields.declared(step.type, i - 1);
        if (!owned(step, i - 1) || !layout.ended(inside)) {
            continue;
        }
        const place = field(step, i - 1);
        step.end(blocks.current(), place);
        // What can wait or fail must leave the rest of the value under it.
        if (layout.deepens(step.link.program, inside) || layout.throws(inside)) {
            blocks.close(step.link);
        }
    }
    return blocks.finish(step);
}

function owned(step: Step, position: uint32): boolean {
    return step.link.layout.fields.at(step.type, position).content.owned();
}

function field(step: mut<Step>, position: uint32): ExpressionId {
    const row: Field = step.link.layout.fields.at(step.type, position);
    return step.part(step.link.names.structs.field(step.type, row.name));
}

// The arm that is there.
function arms(step: mut<Step>): IdList<Statement> {
    let result = new IdList<Statement>();
    let chain: If | null = null;
    const pattern = step.link.layout.generics.pattern(step.type);
    for (let position = step.link.program.types.memberCount(pattern); position > 0; position -= 1) {
        const arm = step.link.program.types.member(pattern, position - 1);
        if (step.link.layout.bitsOnly(arm)) {
            continue;
        }
        let one = new IdList<Statement>();
        const name = itemName(step.link, step.type, arm);
        const payload = step.part(name);
        const place = shown(step.link.tree, payload, "value");
        step.end(one, place);
        const tag = step.part("tag");
        const yes = step.link.tree.block(one);
        const code = step.link.layout.generics.tag(pattern, arm);
        chain = armBranch(step.link, code, tag, yes, chain);
    }
    if (chain !== null) {
        result.append(step.link.tree.addStatement(chain));
    }
    return move(result);
}

// @staticmethod
// def step[C: AnyType](mut releases: Releases[C], caller: C) raises Failure
export function stepping(link: mut<Link>, type: TypeId): Method {
    let variables = new IdList<TypeParameter>();
    const executor = callerVariable(link, variables);
    link.caller = executor;
    let step = new Step(link, type);
    let inputs = new IdList<Parameter>();
    const traversal = runtime1(step.link, runtimeReleases, executor);
    inputs.append(step.link.tree.parameters.add(new Parameter(conventionChange, step.releases, traversal)));
    inputs.append(step.link.tree.parameters.add(new Parameter(conventionRead, step.caller, executor)));
    let statements = new IdList<Statement>();
    const list = reference(step.link.tree, step.releases);
    const at = member(step.link.tree, list, "at");
    const itself = step.link.plain(intrinsicSelf);
    const value = applied(step.link, runtimePlaceat, itself, at);
    statements.append(step.link.tree.addStatement(new Inferred(step.value, value, true)));
    const own = dispatched(step.link.program.types.kind(type))
        ? hidden(step)
        : tagged(step.link.program, type)
          ? arms(step)
          : parts(step);
    for (let i: uint32 = 0; i < own.count(); i += 1) {
        statements.append(own.at(i));
    }
    const body = step.link.tree.block(statements);
    const parameters = step.link.tree.parameters.run(inputs);
    const error = step.link.runtimeType(runtimeFailure);
    let method = new Method(
        "step",
        conventionRead,
        null,
        new Routine(parameters, new Outcome(null, error), body, false, null),
    );
    method.variables = step.link.tree.typeParameters.run(variables);
    method.unbound = true;
    step.link.caller = null;
    return method;
}
