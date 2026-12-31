import type { owned } from "@platform/core";
/** [lld] Move each completed statement directly into the tree when appending its id. */
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type RuntimeName } from "../../runtime/catalog.js";
import type { Binding } from "../../tree/binding.js";
import { type Statement } from "../../tree/statement.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function add(link: mut<Link>, statements: mut<IdList<Statement>>, statement: owned<Statement>): void {
    design();
}

export function call(link: mut<Link>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
    design();
}

export class Step {
    link: mut<Link>;
    readonly releases: Id<Binding>;
    readonly type: TypeId;
    readonly loop: ExpressionId | null;

    constructor(link: mut<Link>, releases: Id<Binding>, type: TypeId, loop: ExpressionId | null) {
        design();
    }

    list(this: mut<Step>): ExpressionId {
        design();
    }

    place(this: mut<Step>): ExpressionId {
        design();
    }

    call(this: mut<Step>, statements: mut<IdList<Statement>>, value: ExpressionId): void {
        design();
    }

    end(this: mut<Step>, statements: mut<IdList<Statement>>, type: TypeId, place: ExpressionId): void {
        design();
    }

    each(
        this: mut<Step>,
        statements: mut<IdList<Statement>>,
        name: RuntimeName,
        place: ExpressionId,
        inside: TypeId,
    ): void {
        design();
    }
}
