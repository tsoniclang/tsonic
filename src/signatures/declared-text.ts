import type { InstanceKey } from "../core/key.js";
import { type DeclarationId, spelling } from "../names/declaration.js";
import { typeParameters } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, type uint32 } from "../platform/core.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import type { Types } from "../types/formation.js";
import type { TypeId, Variable } from "../types/type-rows.js";
import { longestText, settledType, type TypeSource, TypeWriter, writtenType } from "../types/type-text.js";
import type { Headers } from "./completed.js";

function unnamed(kind: string, owner: string): string {
    let text = createText();
    appendText(text, kind);
    appendText(text, owner);
    appendText(text, "`");
    return finishText(text);
}

class DeclaredSource implements TypeSource {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;
    // The package that does not see the private types of the others. Null if every name is shown.
    private readonly reader: string | null;

    constructor(bindings: Bindings, headers: Headers, reader: string | null) {
        this.bindings = bindings;
        this.headers = headers;
        this.reader = reader;
    }

    types(): borrow<Types> { return this.headers.types(); }

    nameOf(declaration: DeclarationId): string {
        const owner = this.hidden(declaration);
        return owner === null ? spelling(this.bindings.syntax(), this.bindings.nameNode(declaration)) : unnamed("a type of `", owner);
    }

    // The package with the declaration, if the reader does not see its name.
    hidden(declaration: DeclarationId): string | null {
        const owner = this.bindings.syntax().fileOf(this.bindings.definition(declaration)).parsed.unit().key().instance;
        return this.reader === null || this.reader === owner || this.bindings.visible(declaration) ? null : owner;
    }

    nameOfParameter(variable: Variable): string {
        const syntax = this.bindings.syntax();
        const list = typeParameters(syntax, this.bindings.definition(variable.declaration));
        if (list === null) throw new Error("Missing type parameters");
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

// A function with its closed types, for a person who writes the package `reader`: `print<int32[]>`, `Box<string>.get`.
export function appliedText(bindings: Bindings, headers: Headers, key: InstanceKey, reader: string): string {
    const source = new DeclaredSource(bindings, headers, reader);
    let writer = new TypeWriter<DeclaredSource>(longestText, true);
    const hidden = source.hidden(key.declaration);
    if (hidden === null && key.owner !== null) {
        writer.type(source, key.owner);
        writer.text(".");
    }
    writer.text(hidden === null ? spelling(bindings.syntax(), bindings.nameNode(key.declaration)) : unnamed("a function of `", hidden));
    for (let slot: uint32 = 0; slot < key.actuals.count; slot += 1) {
        writer.text(slot === 0 ? "<" : ", ");
        writer.type(source, headers.types().argument(key.actuals, slot));
    }
    if (key.actuals.count !== 0) writer.text(">");
    return writer.result();
}
