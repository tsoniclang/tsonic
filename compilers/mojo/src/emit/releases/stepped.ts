import { concat, decimal } from "../../platform/format.js";
import { Specialize } from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";
import { move, type owned } from "@platform/core";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import {
    runtimeAddressof,
    runtimePayloadtype,
    runtimeBoxedtype,
    runtimeElementtype,
    runtimeStepmaybebox,
    type RuntimeName,
    runtimePlaceat,
    runtimeTakefrom,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { Evaluate, type Statement } from "../../tree/statement.js";
import { applied, runtimeCall } from "../adapters/apply.js";
import { ending } from "./ending.js";
import { type ExpressionId, invoke1, invoke, invoke2, member, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { valueType, wildcard } from "../types/typing.js";

export function add(link: mut<Link>, statements: mut<IdList<Statement>>, statement: owned<Statement>): void {
    statements.append(link.tree.addStatement(move(statement)));
}

export function call(link: mut<Link>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
    add(link, statements, new Evaluate(value, true));
}

export function stepName(number: uint32): string {
    return concat("step_", decimal(number));
}

export function binderName(number: uint32): string {
    return concat("bind_step_", decimal(number));
}

// The step of one type: `releases` in it, and the value whose step it is.
export class Step {
    link: mut<Link>;
    readonly releases: Id<Binding>;
    readonly type: TypeId;
    // Null if the release does not need it.
    loop: ExpressionId | null;
    readonly executor: Id<Type>;
    readonly payload: Id<Type>;

    constructor(link: mut<Link>, type: TypeId, executor: Id<Type>, payload: Id<Type>) {
        this.releases = link.tree.bindings.add(new Binding("releases"));
        this.link = link;
        this.type = type;
        this.loop = null;
        this.executor = executor;
        this.payload = payload;
    }

    list(this: mut<Step>): ExpressionId {
        return reference(this.link.tree, this.releases);
    }

    // placeat[T](releases.at)
    place(this: mut<Step>): ExpressionId {
        const list = this.list();
        const at = member(this.link.tree, list, "at");
        return applied(this.link, runtimePlaceat, this.payload, at);
    }

    call(this: mut<Step>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
        call(this.link, statements, value);
    }

    // A zero-size witness binds origins without reading the payload or an element.
    callback(this: mut<Step>, type: TypeId, number: uint32, place: ExpressionId, witness: RuntimeName): ExpressionId {
        const stored = valueType(this.link, type);
        const bound = wildcard(this.link, stored);
        const name = bound ? binderName(number) : stepName(number);
        const binding = this.link.common(name);
        let callee = reference(this.link.tree, binding);
        if (!this.link.layout.releaseLooped(type)) {
            let types = new IdList<Type>();
            types.append(this.executor);
            const run = this.link.tree.types.run(types);
            callee = this.link.tree.addExpression(new Specialize(binding, run));
        }
        if (!bound) {
            return callee;
        }
        const tag = runtimeCall(this.link, witness, place);
        return invoke1(this.link.tree, callee, tag);
    }

    // The end of a part in this place: the next entry of the list, or a call.
    end(this: mut<Step>, statements: mut<IdList<Statement>>, type: TypeId, place: ExpressionId): void {
        const number = this.link.layout.steps.at(type);
        if (number === null) {
            const value = runtimeCall(this.link, runtimeTakefrom, place);
            const statement = ending(this.link, type, value, this.loop);
            return add(this.link, statements, statement);
        }
        const list = this.list();
        const callee = member(this.link.tree, list, "into");
        const at = runtimeCall(this.link, runtimeAddressof, place);
        const step = this.callback(type, number, place, runtimePayloadtype);
        const value = invoke2(this.link.tree, callee, at, step);
        call(this.link, statements, value);
    }

    // stepmaybe(place, releases, step_2[Executor])
    each(
        this: mut<Step>,
        statements: mut<IdList<Statement>>,
        name: RuntimeName,
        place: ExpressionId,
        inside: TypeId,
    ): void {
        const number = this.link.layout.steps.at(inside);
        if (number === null) {
            throw new Error("Expected a type that is released by steps");
        }
        let inputs = new IdList<Expression>();
        inputs.append(place);
        inputs.append(this.list());
        const witness = name.name === runtimeStepmaybebox.name ? runtimeBoxedtype : runtimeElementtype;
        inputs.append(this.callback(inside, number, place, witness));
        const binding = this.link.runtime(name);
        const callee = reference(this.link.tree, binding);
        const value = invoke(this.link.tree, callee, inputs);
        call(this.link, statements, value);
    }
}
