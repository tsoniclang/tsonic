// Opt<T> = T | Bad for T = Lost | Torn. The language has one flat union Lost | Torn | Bad there, and the struct Opt<LostOrTorn>
// of the one generic body holds it as a Bad or as one T.
import { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import { type Scopes, Written } from "../scopes.js";
import type { Shapes } from "../size.js";
import { named } from "../typing.js";
import { tagged } from "../union.js";
import { entered } from "./arguments.js";

export class Flat implements ImplicitlyCopyable {
    // The union of the declaration, and the scope of its parameters.
    readonly pattern: TypeId;
    readonly scope: uint32;
    // The alternative that is a parameter, and the union that the application gives for it.
    readonly part: TypeId;
    readonly union: TypeId;

    constructor(pattern: TypeId, scope: uint32, part: TypeId, union: TypeId) {
        this.pattern = pattern;
        this.scope = scope;
        this.part = part;
        this.union = union;
    }

    // The alternative of the declaration that is this type, or null if the type is inside the union of the part.
    own(program: Program, scopes: Scopes, arm: TypeId): TypeId | null {
        for (let i: uint32 = 0; i < program.types.memberCount(this.pattern); i += 1) {
            const member = program.types.member(this.pattern, i);
            const same = scopes.equal(program, new Written(member, this.scope), new Written(arm, 0));
            if (!member.same(this.part) && same) {
                return member;
            }
        }
        return null;
    }
}

// Null for every other struct, and inside the generic body, which knows T only as a parameter.
export function flatOf(shapes: Shapes, scopes: mut<Scopes>, type: Type): Flat | null {
    const program: borrow<Program> = shapes.program;
    const term = type.term;
    if (term === null || type.variant || type.byType || type.only || !(type.union || type.unionLoan)) {
        return null;
    }
    const union = named(shapes, scopes, new Written(new Id<TypeRow>(term), type.scope));
    if (!tagged(program, union.type) || shapes.table.generics.form(union.type) === null) {
        return null;
    }
    const pattern = shapes.table.generics.pattern(union.type);
    const scope = entered(shapes, scopes, union);
    for (let i: uint32 = 0; i < program.types.memberCount(pattern); i += 1) {
        const member = program.types.member(pattern, i);
        if (!is<Variable>(program.types.at(member).shape)) {
            continue;
        }
        const actual = named(shapes, scopes, new Written(member, scope));
        if (program.types.kind(actual.type).same(kindUnion)) {
            return new Flat(pattern, scope, member, actual.type);
        }
    }
    return null;
}
