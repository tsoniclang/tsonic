import { issueINDEX01, issueNUM04 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { is, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import {
    exceededWidth,
    ScalarSet,
    OpenOperation,
    type SelectedOperation,
    shifts,
} from "../../types/builtins/open-numbers.js";
import { Scalar } from "../../types/domains/value.js";
import type { Value } from "./known.js";

export function shiftLimit(
    syntax: Syntax,
    types: Types,
    site: NodeId,
    operation: SelectedOperation,
    count: Value,
): Finding | null {
    if (!shifts(operation) || !is<Scalar>(count)) {
        return null;
    }
    const set = is<OpenOperation>(operation) ? types.numbers(operation.type) : ScalarSet.of(operation.domain);
    const width = set === null ? null : exceededWidth(set, count.bits.word3);
    if (width === null) {
        return null;
    }
    return Finding.difference(
        issueNUM04,
        syntax.span(syntax.child(site, 1)),
        syntax.span(syntax.child(site, 0)),
        width - 1,
        count.bits.word3,
    );
}

export function indexLimit(
    syntax: Syntax,
    base: NodeId,
    index: NodeId,
    size: uint32 | null,
    value: uint32 | null,
): Finding | null {
    if (size === null || value === null || value < size) {
        return null;
    }
    return Finding.difference(issueINDEX01, syntax.span(index), syntax.span(base), size, value);
}
