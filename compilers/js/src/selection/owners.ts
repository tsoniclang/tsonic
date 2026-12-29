import {
    type Kind,
    kindBoolean,
    kindInt8,
    kindInt16,
    kindInt32,
    kindInt64,
    kindUInt8,
    kindUInt16,
    kindUInt32,
    kindUInt64,
} from "@types/domains/domains";
import { carrierWord } from "@types/rows/carrier";
import { Id } from "@base/identity/id";
import { Cleanup, FieldPart } from "@core/storage/layout";
import { is, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { categoryOwner } from "@source/facts";
import type { TypeRow } from "@types/rows/type-rows";
import { concat } from "../platform/format.js";
import type { Layout } from "../layout/layout.js";
import { codeProvider } from "./diagnostic.js";

function supportedWord(kind: Kind): boolean {
    return (
        kind.same(kindBoolean) ||
        kind.same(kindInt8) ||
        kind.same(kindInt16) ||
        kind.same(kindInt32) ||
        kind.same(kindInt64) ||
        kind.same(kindUInt8) ||
        kind.same(kindUInt16) ||
        kind.same(kindUInt32) ||
        kind.same(kindUInt64)
    );
}

export function checkOwners(program: Program, layout: Layout): Refusal | null {
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (!layout.shapes.closed(type)) {
            continue;
        }
        const carrier = program.types.carrier(type);
        if (carrier !== null && carrierWord.same(carrier.kind) && !supportedWord(program.types.kind(carrier.element))) {
            return new Refusal(codeProvider, "JavaScript requires a boolean or integer word", null);
        }
        const row = program.classLayout(type);
        if (row === null) {
            continue;
        }
        const category = row.form.category;
        if (category === null || !category.same(categoryOwner)) {
            continue;
        }
        // A native owner can describe private storage by its type arguments
        // alone. There is no field to project when releasing that storage.
        let hidden = false;
        let unfinished = false;
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const storage = program.types.hiddenArgument(type, i);
            if (storage === null || !storage.stored()) {
                continue;
            }
            const argument = program.types.argument(type, i);
            hidden = hidden || layout.releasing.has(argument);
            unfinished = unfinished || layout.selection.contents.finish(argument);
        }
        const cleanup = program.cleanup(type);
        if (is<Cleanup>(cleanup)) {
            for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
                const part = program.part(program.at(cleanup.parts, i));
                if (!is<FieldPart>(part)) {
                    continue;
                }
                const field = program.field(program.at(row.fields, part.position));
                if (field.restricted) {
                    hidden = hidden || layout.releasing.has(part.type);
                }
            }
        }
        let problem: string | null = null;
        if (hidden) {
            problem = " holds a value with a release in private native storage";
        }
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            const field = program.field(program.at(row.fields, i));
            if (field.restricted && field.content.owned() && layout.selection.contents.finish(field.type)) {
                unfinished = true;
            }
        }
        if (unfinished) {
            problem = " holds a value that needs explicit finish in private native storage";
        }
        if (program.copies(type)) {
            problem = " cannot implement Clone because JavaScript does not copy a library object";
        }
        if (problem !== null) {
            return new Refusal(codeProvider, concat(row.name, problem), siteOf(program, row.origin));
        }
    }
    return null;
}
