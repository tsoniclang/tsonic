import { Id } from "../base/id.js";
import { Error, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import type { Children } from "./children.js";
import { declaration } from "./declaration-data.js";
import type { Completion } from "./events.js";
import { expression } from "./expression-data.js";
import type { TextIndex } from "../base/text-index.js";
import type { SourceText } from "../platform/text.js";
import { formBlock, formModulePath, formOriginMap, formReturn, formStringLiteral } from "./forms.js";
import type { FunctionModifier } from "./modifier.js";
import { Identifier, Quoted, type Production } from "./production.js";
import { statement } from "./statement-data.js";
import { typeSyntax } from "./type-data.js";

export class Visibility implements ImplicitlyCopyable {
    readonly exported: boolean;
    readonly suspension: FunctionModifier | null;

    constructor(exported: boolean, suspension: FunctionModifier | null) {
        this.exported = exported;
        this.suspension = suspension;
    }
}

function identifier(words: mut<TextIndex>, source: SourceText, event: Completion): Identifier | null {
    const span = event.span;
    const word = event.decoded() ?? source.slice(span.start(), span.end());
    if (word === null) throw new Error("Name outside source");
    const index = words.intern(word);
    return index === null ? null : new Identifier(event.form(), new Id<string>(index));
}

export function buildProduction(words: mut<TextIndex>, source: SourceText, event: Completion, parts: Children,
    header: Visibility | null): Production | null {
    const form = event.form();
    if (form.name()) return identifier(words, source, event);
    if (form.same(formStringLiteral) || form.same(formModulePath)) {
        const text = event.decoded();
        if (text === null) throw new Error("Quoted token lost its spelling");
        return new Quoted(form, text);
    }
    if (parts.count === 0 && !form.same(formBlock) && !form.same(formReturn) && !form.same(formOriginMap)) {
        return form;
    }
    const value = expression(form, parts, event.literalOnly);
    if (value !== null) return value;
    const type = typeSyntax(form, parts);
    if (type !== null) return type;
    const command = statement(form, parts);
    if (command !== null) return command;
    const item = declaration(form, parts, header !== null && header.exported, header === null ? null : header.suspension);
    if (item !== null) return item;
    throw new Error("Unrecognized completed production");
}
