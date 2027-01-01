import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type owned, type uint32, type borrow, Error } from "../../platform/core.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeRange, TypeId, Variable } from "../../types/rows/type-rows.js";
import { TypeWriter, longestText, settledType, type TypeSource, writtenType } from "../../types/relations/type-text.js";
import type { Headers } from "../contracts/completed.js";

// For a name that the reader does not see.
export function unnamed(phrase: string, owner: string): string {
    let text = createText();
    appendText(text, phrase);
    appendText(text, owner);
    appendText(text, "`");
    return finishText(text);
}

export class DeclaredSource implements TypeSource {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;
    // The package that does not see the private types of the others. Null if every name is shown.
    private readonly reader: string | null;

    constructor(bindings: Bindings, headers: Headers, reader: owned<string | null>) {
        this.bindings = bindings;
        this.headers = headers;
        this.reader = reader;
    }

    types(): borrow<Types> {
        return this.headers.types();
    }

    nameOf(declaration: DeclarationId): string {
        const owner = this.hidden(declaration);
        return owner === null
            ? spelling(this.bindings.syntax(), this.bindings.nameNode(declaration))
            : unnamed("a type of `", owner);
    }

    // The package with the declaration, if the reader does not see its name.
    hidden(declaration: DeclarationId): string | null {
        const owner = this.bindings.syntax().fileOf(this.bindings.definition(declaration)).parsed.unit().key().instance;
        return this.reader === null || this.reader === owner || this.bindings.visible(declaration) ? null : owner;
    }

    nameOfParameter(variable: Variable): string {
        const syntax = this.bindings.syntax();
        const list = typeParameters(syntax, this.bindings.definition(variable.declaration));
        if (list === null) {
            throw new Error("Missing type parameters");
        }
        return spelling(syntax, syntax.child(syntax.child(list, variable.position), 0));
    }
}

// The type as its program writes it, for a finding.
export function declaredText(bindings: Bindings, headers: Headers, type: TypeId): string {
    return writtenType(new DeclaredSource(bindings, headers, null), type);
}

// The same text for every order of the files and of what is in them.
export function settledText(bindings: Bindings, headers: Headers, type: TypeId): string {
    return settledType(new DeclaredSource(bindings, headers, null), type);
}

export function failedCheck(bindings: Bindings, headers: Headers, target: DeclarationId, inputs: TypeRange): string {
    const types = headers.types();
    const source = new DeclaredSource(bindings, headers, null);
    let writer = new TypeWriter<DeclaredSource>(longestText, true);
    writer.text(source.nameOf(target));
    writer.text("(");
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        if (i !== 0) {
            writer.text(", ");
        }
        const term = types.argument(inputs, i);
        writer.type(source, types.calculations.answer(term) ?? term);
    }
    writer.text(") returned false");
    return writer.result();
}
