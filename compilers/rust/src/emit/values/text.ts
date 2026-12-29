import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { Join } from "@core/operations/build";
import { type Constant, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { Taken } from "@core/storage/place";
import { is, type mut, type uint32 } from "@platform/core";

import type { Program } from "@program/rows/program";
import { floating, kindChar, kindBoolean, kindString, numeric } from "@types/domains/domains";

import { Builtin, type Expression, Template, TextValue } from "../../tree/expression.js";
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
    return kind.same(kindChar) || kind.same(kindBoolean) || kind.same(kindString) ? false : null;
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
