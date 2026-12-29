import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { Join } from "@core/operations/build";
import { type Constant, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { Taken } from "@core/storage/place";
import { is, type mut, type uint32 } from "@platform/core";

import type { Program } from "@program/rows/program";
import { widthOf, signedInteger } from "@types/domains/numbers";
import { type Kind, floating, kindChar, kindBoolean, kindString, numeric } from "@types/domains/domains";

import { Builtin, type Expression, Template, TemplatePart, TextValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

// The formatter has already converted floats into Text. Other scalars have
// a decimal or UTF-8 upper bound, including the sign of a signed minimum.
function bound(kind: Kind): uint32 {
    if (kind.same(kindBoolean)) {
        return 5;
    }
    if (kind.same(kindChar)) {
        return 4;
    }
    const domain = numeric(kind);
    if (domain === null || floating(domain)) {
        return 0;
    }
    const bits = widthOf(domain);
    const signed = signedInteger(domain);
    if (bits === 8) {
        return signed ? 4 : 3;
    }
    if (bits === 16) {
        return signed ? 6 : 5;
    }
    if (bits === 32) {
        return signed ? 11 : 10;
    }
    if (bits === 64) {
        return 20;
    }
    return signed ? 40 : 39;
}

function partKind(program: Program, code: Verified, value: Taken): Kind | null {
    if (is<Id<Constant>>(value)) {
        const row = program.value(value);
        if (!is<ScalarConstant>(row)) {
            return is<TextConstant>(row) ? kindString : null;
        }
        return row.value.kind;
    }
    const kind = program.types.kind(code.body.slot(value).type);
    return kind.numeric() || kind.same(kindChar) || kind.same(kindBoolean) || kind.same(kindString) ? kind : null;
}

export function join(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Join): Assign | null {
    let parts = new IdList<TemplatePart>();
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        const input = code.body.taken(code.body.at(row.parts, i));
        const kind = partKind(program, code, input);
        if (kind === null) {
            return null;
        }
        const domain = numeric(kind);
        const show = domain !== null && floating(domain);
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
            parts.append(tree.templateParts.add(new TemplatePart(text, 0)));
        } else {
            parts.append(tree.templateParts.add(new TemplatePart(part, bound(kind))));
        }
    }
    if (parts.count() === 0) {
        return new Assign(frame.name(row.result), tree.expressions.add(new TextValue("", true)));
    }
    const run = tree.templateParts.run(parts);
    return new Assign(frame.name(row.result), tree.expressions.add(new Template(run)));
}
