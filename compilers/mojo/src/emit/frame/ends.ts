import { is, type uint32 } from "@platform/core";
import type { Block } from "../../tree/block.js";
import {
    Assign,
    Stop,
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
import { Reference } from "../../tree/expression.js";
import type { Binding } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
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
    return !is<Stop>(row);
}

// Whether every `break` out of the loop around this block gives the signal a value first.
export function signals(link: Link, block: Block, signal: Id<Binding>): boolean {
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const row = link.tree.statement(block, i);
        if (is<Jump>(row) && row.same(jumpBreak)) {
            const before = i === 0 ? null : link.tree.statement(block, i - 1);
            if (before === null || !is<Assign>(before)) {
                return false;
            }
            const target = link.tree.expressions.at(before.target);
            if (!is<Reference>(target) || !target.binding.same(signal)) {
                return false;
            }
        }
        if (is<If>(row) && (!signals(link, row.yes, signal) || (row.no !== null && !signals(link, row.no, signal)))) {
            return false;
        }
        if (is<Protect>(row)) {
            const handler = row.handler;
            if (!signals(link, row.body, signal) || (handler !== null && !signals(link, handler.body, signal))) {
                return false;
            }
        }
        if (is<Match>(row)) {
            return false;
        }
    }
    return true;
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
