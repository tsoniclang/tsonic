import { Character } from "../../tree/literal.js";
import type { Slot } from "@core/storage/slot";
import { BuiltInTarget, type Call } from "@core/operations/call";
import {
    type BuiltIn,
    builtParse,
    builtTrim,
    builtUpper,
    builtLower,
    builtIsEmpty,
    builtByteCount,
    builtCharacterCount,
    builtCompare,
    builtContains,
    builtStartsWith,
    builtEndsWith,
    builtToBytes,
    builtFromCode,
    builtFromBytes,
    builtStart,
    builtEnd,
    builtNext,
    builtPrevious,
    builtCode,
    builtOffset8,
    builtAt8,
    builtOffset16,
    builtAt16,
    builtAfter,
    builtFindLast,
    builtJoin,
    builtSplit,
    builtReplaceAll,
    builtErrorText,
    builtFind,
    builtSlice,
} from "@types/builtins/operations";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { Join } from "@core/operations/build";
import { type Constant, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { Taken } from "@core/storage/place";
import { is, type mut, type uint32 } from "@platform/core";
import { scalarAt, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import type { Program } from "@program/rows/program";
import { floating, kindChar, kindBoolean, kindIndex, kindString, numeric } from "@types/domains/domains";
import { rustContains, rustStartsWith, rustEndsWith } from "../../tree/operator.js";
import { countOf } from "../operations/list.js";
import { ByteStep, Binary, Method, Builtin, type Expression, Template, TextValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

function formatFloat(program: Program, code: Verified, value: Taken): boolean | null {
    if (is<Id<Constant>>(value)) {
        const row = program.value(value);
        if (!is<ScalarConstant>(row)) {
            return is<TextConstant>(row) ? false : null;
        }
        const domain = numeric(row.value.kind);
        return domain !== null && floating(domain);
    }
    const kind = program.types.kind(code.body.slot(value).type);
    const domain = numeric(kind);
    if (domain !== null) {
        return floating(domain);
    }
    return kind.same(kindChar) || kind.same(kindBoolean) || kind.same(kindString) || kind.same(kindIndex)
        ? false
        : null;
}

export function join(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Join): Assign | null {
    let parts = new IdList<Expression>();
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        const input = code.body.taken(code.body.at(row.parts, i));
        const show = formatFloat(program, code, input);
        if (show === null) {
            return null;
        }
        const part = taken(tree, frame, program, input);
        if (part === null) {
            return null;
        }
        // An omitted prefix contributes the empty literal. Keep a lone
        // text operand in its existing representation, including its owner.
        const value = tree.expressions.at(part);
        if (is<TextValue>(value) && value.text === "") {
            continue;
        }
        if (
            parts.count() === 0 &&
            i + 1 === row.parts.count &&
            (is<TextValue>(value) ||
                (!is<Id<Constant>>(input) && program.types.kind(code.body.slot(input).type).same(kindString)))
        ) {
            return new Assign(frame.name(row.result), part);
        }
        const integer =
            !show &&
            row.parts.count === 1 &&
            !is<Id<Constant>>(input) &&
            program.types.kind(code.body.slot(input).type).numeric();
        if (show || integer) {
            let argument = new IdList<Expression>();
            argument.append(part);
            const run = tree.expressions.run(argument);
            const path = integer ? "tsonic_runtime::Text::integer" : "tsonic_runtime::number_text::show";
            const text = tree.expressions.add(new Builtin(path, run, false));
            if (row.parts.count === 1) {
                return new Assign(frame.name(row.result), text);
            }
            parts.append(text);
        } else {
            parts.append(part);
        }
    }
    if (parts.count() === 0) {
        return new Assign(frame.name(row.result), tree.expressions.add(new TextValue("", true)));
    }
    const run = tree.expressions.run(parts);
    return new Assign(frame.name(row.result), tree.expressions.add(new Template(run)));
}

// Only the needle changes representation. A replacement is always text.
export function scalarNeedle(op: BuiltIn, text: string): Character | null {
    if (!(
        op.same(builtContains) ||
        op.same(builtStartsWith) ||
        op.same(builtEndsWith) ||
        op.same(builtFind) ||
        op.same(builtFindLast) ||
        op.same(builtAfter) ||
        op.same(builtSplit) ||
        op.same(builtReplaceAll)
    )) {
        return null;
    }
    const scalar = scalarAt(text, 0);
    return scalar !== null && unitWidth(scalar) === unitLength(text) ? new Character(scalar) : null;
}

export function walkMethod(
    tree: mut<Tree>,
    frame: Frame,
    code: Verified,
    row: Call,
    args: IdList<Expression>,
): Id<Expression> | null {
    const target = row.target;
    if (!is<BuiltInTarget>(target) || row.inputs.count !== 1) {
        return null;
    }
    const op = target.operation;
    const result = row.result;
    if (op.same(builtEnd)) {
        if (result === null || frame.uses.walks.source(result) === null) {
            return null;
        }
        return tree.expressions.add(new Method(args.at(0), "len"));
    }
    if (!op.same(builtNext) && !op.same(builtPrevious) && !op.same(builtCode)) {
        return null;
    }
    const input = code.body.taken(code.body.at(row.inputs, 0));
    if (!is<Id<Slot>>(input)) {
        return null;
    }
    const source = frame.uses.walks.source(input);
    if (source === null) {
        return null;
    }
    return tree.expressions.add(
        new ByteStep(frame.name(source), args.at(0), op.same(builtPrevious), op.same(builtCode)),
    );
}

export function textMethod(tree: mut<Tree>, op: BuiltIn, args: IdList<Expression>): Id<Expression> | null {
    if (op.same(builtIsEmpty) || op.same(builtByteCount) || op.same(builtCharacterCount)) {
        const text = args.at(0);
        if (op.same(builtIsEmpty)) {
            return tree.expressions.add(new Method(text, "is_empty"));
        }
        const bytes = op.same(builtByteCount);
        const source = bytes ? text : tree.expressions.add(new Method(text, "chars"));
        const length = tree.expressions.add(new Method(source, bytes ? "len" : "count"));
        return countOf(tree, length);
    }
    if (!op.same(builtContains) && !op.same(builtStartsWith) && !op.same(builtEndsWith)) {
        return null;
    }
    const method = op.same(builtContains) ? rustContains : op.same(builtStartsWith) ? rustStartsWith : rustEndsWith;
    const needle = args.at(1);
    const pattern = is<Character>(tree.expressions.at(needle))
        ? needle
        : tree.expressions.add(new Method(needle, "as_str"));
    return tree.expressions.add(new Binary(args.at(0), method, pattern));
}

export function textFunction(op: BuiltIn, count: uint32): string | null {
    if (op.same(builtParse)) {
        return "tsonic_runtime::number_text::parse";
    }
    if (op.same(builtTrim)) {
        return "tsonic_runtime::words::trim";
    }
    if (op.same(builtUpper)) {
        return "tsonic_runtime::words::upper";
    }
    if (op.same(builtLower)) {
        return "tsonic_runtime::words::lower";
    }
    if (op.same(builtCompare)) {
        return "tsonic_runtime::words::compare";
    }
    if (op.same(builtToBytes)) {
        return "tsonic_runtime::words::bytes";
    }
    if (op.same(builtFromCode)) {
        return "tsonic_runtime::words::from_code";
    }
    if (op.same(builtFromBytes)) {
        return "tsonic_runtime::words::from_bytes";
    }
    if (op.same(builtStart)) {
        return "tsonic_runtime::position::start";
    }
    if (op.same(builtEnd)) {
        return "tsonic_runtime::position::end";
    }
    if (op.same(builtNext)) {
        return "tsonic_runtime::position::next";
    }
    if (op.same(builtPrevious)) {
        return "tsonic_runtime::position::previous";
    }
    if (op.same(builtCode)) {
        return "tsonic_runtime::position::code";
    }
    if (op.same(builtOffset8)) {
        return "tsonic_runtime::position::offset8";
    }
    if (op.same(builtAt8)) {
        return "tsonic_runtime::position::at8";
    }
    if (op.same(builtOffset16)) {
        return "tsonic_runtime::position::offset16";
    }
    if (op.same(builtAt16)) {
        return "tsonic_runtime::position::at16";
    }
    if (op.same(builtAfter)) {
        return "tsonic_runtime::position::after";
    }
    if (op.same(builtFindLast)) {
        return "tsonic_runtime::position::find_last";
    }
    if (op.same(builtJoin)) {
        return "tsonic_runtime::split::join";
    }
    if (op.same(builtSplit)) {
        return "tsonic_runtime::split::split";
    }
    if (op.same(builtReplaceAll)) {
        return "tsonic_runtime::split::replace_all";
    }
    if (op.same(builtErrorText)) {
        return "tsonic_runtime::Failure::message";
    }
    if (op.same(builtFind)) {
        return count === 2 ? "tsonic_runtime::position::find" : "tsonic_runtime::position::find_from";
    }
    if (op.same(builtSlice)) {
        return count === 2 ? "tsonic_runtime::position::tail" : "tsonic_runtime::position::slice";
    }
    return null;
}
