import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { TypeId } from "@types/rows/type-rows";
import { type mut } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { type Statement } from "../../tree/statement.js";
import { Closed } from "../frame/closed.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { Chain } from "./release.js";

export function releaseEntry(link: mut<Link>, types: Closed, owner: TypeId, part: TypeId): ExpressionId {
    design();
}

export class Parts {
    chain: Chain;

    constructor(types: Closed, owner: TypeId) {
        design();
    }

    waits(): boolean {
        design();
    }

    add(this: mut<Parts>, link: mut<Link>, type: TypeId, value: ExpressionId): void {
        design();
    }

    finish(this: mut<Parts>, link: mut<Link>, work: ExpressionId | null): IdList<Statement> {
        design();
    }
}

export function endParameter(link: mut<Link>, inputs: mut<IdList<Binding>>, needed: boolean): Id<Binding> | null {
    design();
}

export function writeRelease(link: mut<Link>, types: Closed, type: TypeId): void {
    design();
}

export function writeStep(link: mut<Link>, types: Closed, type: TypeId): void {
    design();
}
