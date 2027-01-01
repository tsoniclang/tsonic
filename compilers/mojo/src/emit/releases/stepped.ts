import { move, type owned } from "@platform/core";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAddressof, type RuntimeName, runtimePlaceat, runtimeTakefrom } from "../../runtime/catalog.js";
import type { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { Evaluate, type Statement } from "../../tree/statement.js";
import { applied, runtimeCall } from "../adapters/apply.js";
import { ending } from "./ending.js";
import { type ExpressionId, integer, invoke, invoke2, member, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { valueType } from "../types/typing.js";

export function add(link: mut<Link>, statements: mut<IdList<Statement>>, statement: owned<Statement>): void {
    statements.append(link.tree.addStatement(move(statement)));
}

export function call(link: mut<Link>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
    add(link, statements, new Evaluate(value, true));
}

// The step of one type: `releases` in it, and the value whose step it is.
export class Step {
    link: mut<Link>;
    readonly releases: Id<Binding>;
    readonly type: TypeId;
    // Null if the release does not need it.
    readonly loop: ExpressionId | null;

    constructor(link: mut<Link>, releases: Id<Binding>, type: TypeId, loop: ExpressionId | null) {
        this.link = link;
        this.releases = releases;
        this.type = type;
        this.loop = loop;
    }

    list(this: mut<Step>): ExpressionId {
        return reference(this.link.tree, this.releases);
    }

    // placeat[T](releases.at)
    place(this: mut<Step>): ExpressionId {
        const list = this.list();
        const at = member(this.link.tree, list, "at");
        const form = valueType(this.link, this.type);
        return applied(this.link, runtimePlaceat, form, at);
    }

    call(this: mut<Step>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
        call(this.link, statements, value);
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
        const step = integer(this.link.tree, number);
        const value = invoke2(this.link.tree, callee, at, step);
        call(this.link, statements, value);
    }

    // stepmaybe(place, releases, 2)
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
        inputs.append(integer(this.link.tree, number));
        const binding = this.link.runtime(name);
        const callee = reference(this.link.tree, binding);
        const value = invoke(this.link.tree, callee, inputs);
        call(this.link, statements, value);
    }
}
