import type { ImplicitlyCopyable } from "../platform/core.js";
import type { Span } from "../source/span.js";
import { formAwait, formYield, type SyntaxForm } from "./forms.js";

export class FunctionModifier implements ImplicitlyCopyable {
    readonly generator: boolean;
    readonly span: Span;

    private constructor(generator: boolean, span: Span) {
        this.generator = generator;
        this.span = span;
    }

    static asynchronous(span: Span): FunctionModifier {
        return new FunctionModifier(false, span);
    }

    static starred(span: Span): FunctionModifier {
        return new FunctionModifier(true, span);
    }

    permits(form: SyntaxForm): boolean { return this.generator ? form.same(formYield) : form.same(formAwait); }
}
