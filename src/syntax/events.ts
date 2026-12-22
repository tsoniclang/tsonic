import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { SyntaxForm } from "./forms.js";
import { numericSyntax } from "./operator-forms.js";

class Decoded implements ImplicitlyCopyable {
    readonly form: SyntaxForm;
    readonly text: string;

    constructor(form: SyntaxForm, text: string) {
        this.form = form;
        this.text = text;
    }
}

type Content = SyntaxForm | Decoded;

// Postorder lets the parser abandon a speculative production by trimming one suffix.
export class Completion implements ImplicitlyCopyable {
    private readonly content: Content;
    readonly span: Span;
    readonly width: uint32;
    readonly literalOnly: boolean;

    constructor(content: Content, span: Span, width: uint32, literalOnly: boolean) {
        this.content = content;
        this.span = span;
        this.width = width;
        this.literalOnly = literalOnly;
    }

    form(): SyntaxForm {
        const content = this.content;
        return is<Decoded>(content) ? content.form : content;
    }

    decoded(): string | null {
        const content = this.content;
        return is<Decoded>(content) ? content.text : null;
    }
}

export class Completions {
    private events: List<Completion>;

    constructor() { this.events = createList<Completion>(); }

    count(): uint32 { return rowCount(this.events); }
    at(position: uint32): Completion { return rowAt(this.events, position); }
    lastEnd(): uint32 { return this.at(this.count() - 1).span.end(); }

    text(this: mut<Completions>, form: SyntaxForm, span: Span, decoded: string | null): void {
        const content: Content = decoded === null ? form : new Decoded(form, decoded);
        appendRow(this.events, new Completion(content, span, 1, false));
    }

    discard(this: mut<Completions>, first: uint32): void {
        while (rowCount(this.events) > first) popRow(this.events);
    }

    leaf(this: mut<Completions>, form: SyntaxForm, span: Span): void {
        appendRow(this.events, new Completion(form, span, 1, numericSyntax(form)));
    }

    close(this: mut<Completions>, form: SyntaxForm, span: Span, first: uint32): void {
        const end = this.count();
        let literalOnly = numericSyntax(form);
        let cursor = end;
        while (literalOnly && cursor > first) {
            const child = rowAt(this.events, cursor - 1);
            literalOnly = child.literalOnly;
            cursor -= child.width;
        }
        appendRow(this.events, new Completion(form, span, end - first + 1, literalOnly));
    }
}
