import { type DeclarationId, spelling } from "../names/declaration.js";
import { typeParameters } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error } from "../platform/core.js";
import type { Types } from "../types/formation.js";
import type { TypeId, Variable } from "../types/type-rows.js";
import { settledType, type TypeSource, writtenType } from "../types/type-text.js";
import type { Headers } from "./completed.js";

class DeclaredSource implements TypeSource {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;

    constructor(bindings: Bindings, headers: Headers) {
        this.bindings = bindings;
        this.headers = headers;
    }

    types(): borrow<Types> { return this.headers.types(); }
    nameOf(declaration: DeclarationId): string { return spelling(this.bindings.syntax(), this.bindings.nameNode(declaration)); }

    nameOfParameter(variable: Variable): string {
        const syntax = this.bindings.syntax();
        const list = typeParameters(syntax, this.bindings.definition(variable.declaration));
        if (list === null) throw new Error("Missing type parameters");
        return spelling(syntax, syntax.child(syntax.child(list, variable.position), 0));
    }
}

// The type as its program writes it, for a finding.
export function declaredText(bindings: Bindings, headers: Headers, type: TypeId): string {
    return writtenType(new DeclaredSource(bindings, headers), type);
}

// The same text for every order of the files and of what is in them.
export function settledText(bindings: Bindings, headers: Headers, type: TypeId): string {
    return settledType(new DeclaredSource(bindings, headers), type);
}
