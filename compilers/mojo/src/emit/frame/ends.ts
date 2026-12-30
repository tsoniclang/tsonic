import { is, type uint32 } from "@platform/core";
import { runtimeUnreached } from "../../runtime/catalog.js";
import type { Block } from "../../tree/block.js";
import {
    Evaluate,
    If,
    type Jump,
    jumpBreak,
    Match,
    Protect,
    Raise,
    Return,
    type Statement,
    While,
} from "../../tree/statement.js";
import type { Link } from "./link.js";

// Whether Mojo can come to the place behind this block.
export function passes(link: Link, block: Block): boolean {
    return block.count === 0 || passed(link, link.tree.statement(block, block.count - 1));
}

export function passed(link: Link, row: Statement): boolean {
    if (is<Return>(row) || is<Raise>(row) || is<Jump>(row)) {
        return false;
    }
    if (is<If>(row)) {
        return row.no === null || passes(link, row.yes) || passes(link, row.no);
    }
    if (is<While>(row)) {
        return row.test !== null || breaks(link, row.body);
    }
    if (is<Protect>(row)) {
        const finalizer = row.finalizer;
        const handler = row.handler;
        if (finalizer !== null && !passes(link, finalizer)) {
            return false;
        }
        return passes(link, row.body) || (handler !== null && passes(link, handler.body));
    }
    if (is<Match>(row)) {
        for (let i: uint32 = 0; i < row.cases.count; i += 1) {
            if (passes(link, link.tree.cases.at(link.tree.cases.item(row.cases, i)).body)) {
                return true;
            }
        }
        return passes(link, row.otherwise);
    }
    return !is<Evaluate>(row) || !link.calls(row.value, runtimeUnreached);
}

// Whether a `break` of this block leaves the loop around it.
function breaks(link: Link, block: Block): boolean {
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const row = link.tree.statement(block, i);
        if (is<Jump>(row) && row.same(jumpBreak)) {
            return true;
        }
        if (is<If>(row) && (breaks(link, row.yes) || (row.no !== null && breaks(link, row.no)))) {
            return true;
        }
        if (is<Protect>(row)) {
            const handler = row.handler;
            const finalizer = row.finalizer;
            if (
                breaks(link, row.body) ||
                (handler !== null && breaks(link, handler.body)) ||
                (finalizer !== null && breaks(link, finalizer))
            ) {
                return true;
            }
        }
        if (is<Match>(row)) {
            for (let j: uint32 = 0; j < row.cases.count; j += 1) {
                if (breaks(link, link.tree.cases.at(link.tree.cases.item(row.cases, j)).body)) {
                    return true;
                }
            }
            if (breaks(link, row.otherwise)) {
                return true;
            }
        }
    }
    return false;
}
