import { Id } from "@base/identity/id";
import { type Constant, type ConstantId, PatternConstant } from "@core/storage/constant";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import {
    type BuiltIn,
    builtRegExp,
    builtTest,
    builtMatch,
    builtMatches,
    builtSwap,
    builtSwapAll,
    builtDivide,
    builtMatchText,
    builtMatchStart,
    builtMatchEnd,
    builtGroup,
    builtGroupStart,
    builtGroupEnd,
    builtNamed,
    builtNamedStart,
    builtNamedEnd,
} from "@types/builtins/operations";
import { type Expression, PatternValue } from "../../tree/expression.js";
import { Pattern } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";

export function literalPattern(
    tree: mut<Tree>,
    program: Program,
    id: ConstantId,
    row: PatternConstant,
): Id<Expression> | null {
    for (let i: uint32 = 0; i < id.position; i += 1) {
        const other = program.value(new Id<Constant>(i));
        if (is<PatternConstant>(other) && other.value.same(row.value)) {
            return tree.expressions.add(new PatternValue(i));
        }
    }
    return tree.expressions.add(new PatternValue(id.position));
}

// Collect only the patterns reached by the selected modules.
export function patterns(root: mut<Tree>, tree: Tree, program: Program): void {
    for (let i: uint32 = 0; i < tree.expressions.count(); i += 1) {
        const entry = tree.expressions.row(i);
        if (!is<PatternValue>(entry)) {
            continue;
        }
        let present = false;
        for (let j: uint32 = 0; j < root.items.count(); j += 1) {
            const item = root.items.row(j);
            if (is<Pattern>(item) && item.index === entry.index) {
                present = true;
                break;
            }
        }
        if (present) {
            continue;
        }
        const row = program.value(new Id<Constant>(entry.index));
        if (is<PatternConstant>(row)) {
            const flags = row.value.flags;
            root.items.add(new Pattern(entry.index, row.value.text, flags.everyLine, flags.dotAll, flags.ignoresCase));
        }
    }
}

export function patternFunction(op: BuiltIn, count: uint32): string | null {
    if (op.same(builtRegExp)) {
        return "tsonic_runtime::create_pattern";
    }
    if (op.same(builtTest)) {
        return "tsonic_runtime::pattern::test";
    }
    if (op.same(builtMatch)) {
        return count === 2 ? "tsonic_runtime::pattern::search" : "tsonic_runtime::pattern::search_from";
    }
    if (op.same(builtMatches)) {
        return "tsonic_runtime::pattern_matches::matches";
    }
    if (op.same(builtSwap)) {
        return "tsonic_runtime::pattern::replace";
    }
    if (op.same(builtSwapAll)) {
        return "tsonic_runtime::pattern::replace_all";
    }
    if (op.same(builtDivide)) {
        return "tsonic_runtime::pattern::split";
    }
    if (op.same(builtMatchText)) {
        return "tsonic_runtime::pattern::text";
    }
    if (op.same(builtMatchStart)) {
        return "tsonic_runtime::pattern::start";
    }
    if (op.same(builtMatchEnd)) {
        return "tsonic_runtime::pattern::end";
    }
    if (op.same(builtGroup)) {
        return "tsonic_runtime::pattern::group";
    }
    if (op.same(builtGroupStart)) {
        return "tsonic_runtime::pattern::group_start";
    }
    if (op.same(builtGroupEnd)) {
        return "tsonic_runtime::pattern::group_end";
    }
    if (op.same(builtNamed)) {
        return "tsonic_runtime::pattern::named";
    }
    if (op.same(builtNamedStart)) {
        return "tsonic_runtime::pattern::named_start";
    }
    if (op.same(builtNamedEnd)) {
        return "tsonic_runtime::pattern::named_end";
    }
    return null;
}
