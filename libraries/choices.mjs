import ts from "typescript";
import { bound } from "./generics.mjs";
import { instantiate } from "./types.mjs";

const F = ts.TypeFlags, S = ts.SymbolFlags;
const deepest = 5, longest = 60;
const words = [[F.StringLike & ~F.StringLiteral, "string"], [F.NumberLike & ~F.NumberLiteral, "float64"], [F.BooleanLike & ~F.BooleanLiteral, "boolean"], [F.Any | F.Unknown, "unknown"],
    [F.Null, "null"], [F.Undefined, "undefined"], [F.Void, "void"], [F.Never, "never"], [F.BigIntLike, "bigint"], [F.ESSymbolLike, "symbol"]];

// A class or an interface with type parameters is described for the types that a package names. One choice of types is one
// class. If all parameters have a bound, there is one class for all choices.
export class Choices {
    // The choices of each declaration, and the one of each type.
    #known = new Map();
    #found = new Map();
    #bare = new Map();

    constructor(checker, homes) { this.checker = checker; this.homes = homes; }

    #text(type) { return this.checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.InTypeAlias); }

    // A type as a text that is the same in each program, whatever its folder is and in which order it reads the types.
    // `any` and `unknown` have the same form.
    #key(type, depth = 0) {
        const next = item => this.#key(item, depth + 1);
        if (type.flags & (F.Any | F.Unknown)) return "unknown";
        if (depth > deepest + 1) return this.#text(type);
        if (type.isUnionOrIntersection()) return "(" + type.types.map(next).sort().join(type.isUnion() ? " | " : " & ") + ")";
        if ((type.flags & F.Object) === 0) return this.#text(type);
        const given = type.target === undefined ? [] : this.checker.getTypeArguments(type);
        if (type.symbol !== undefined && type.symbol.flags & (S.Class | S.Interface)) {
            const { home, name } = this.homes.of(type.symbol);
            return home.key + "|" + name + "<" + given.slice(0, type.target?.typeParameters?.length ?? 0).map(next).join(", ") + ">";
        }
        if (given.length > 0 || type.getCallSignatures().length > 0 || type.getConstructSignatures().length > 0 || this.checker.getIndexInfosOfType(type).length > 0) return this.#text(type);
        const fields = this.checker.getPropertiesOfType(type).map(item => item.name + (item.flags & S.Optional ? "?: " : ": ") + next(this.checker.getTypeOfSymbol(item)));
        return "{" + fields.sort().join("; ") + "}";
    }

    // The declaration of a type that is described for each choice, or null.
    #declared(type) {
        const target = type.target ?? type;
        if (type.symbol === undefined || (type.symbol.flags & (S.Class | S.Interface)) === 0 || target.typeParameters === undefined) return null;
        return target.typeParameters.some(item => bound(this.checker, item) === undefined) ? target : null;
    }

    #arguments(type) { return this.checker.getTypeArguments(type).slice(0, type.target.typeParameters.length); }

    // The type that the name alone means.
    bare(type) {
        const target = this.#declared(type);
        if (target === null) return type;
        if (!this.#bare.has(target)) {
            const own = target.typeParameters, { checker } = this;
            const chosen = own.map(item => checker.getDefaultFromTypeParameter(item) ?? bound(checker, item) ?? checker.getUnknownType());
            let made = target;
            // A default can name another parameter. What is left after that names itself.
            for (const _ of own) made = instantiate(checker, made, own, chosen);
            this.#bare.set(target, instantiate(checker, made, own, own.map(() => checker.getUnknownType())));
        }
        return this.#bare.get(target);
    }

    #fits(one, two) { return this.checker.isTypeAssignableTo(one, two) && this.checker.isTypeAssignableTo(two, one); }

    #same(one, two) { return one === two || (this.#key(one) === this.#key(two) && this.#fits(one, two)); }

    // The choice of a type: the first type that is the same one, what its name has behind that of the declaration, and its
    // text in TypeScript. Null for a type that is no choice.
    of(type) {
        if (!this.#found.has(type)) this.#found.set(type, this.#choice(type));
        return this.#found.get(type);
    }

    #choice(type) {
        const target = this.#declared(type);
        if (target === null) return null;
        if (!this.#known.has(target)) this.#known.set(target, [this.#row(this.bare(type), "")]);
        const rows = this.#known.get(target);
        const key = this.#key(type);
        let row = rows.find(item => item.type === type || item.base === key && this.#fits(item.type, type));
        if (row === undefined) {
            row = this.#row(this.#usual(type), this.#behind(type));
            // Two different types can have the same key, such as two functions whose texts name different classes.
            const alike = rows.filter(item => item.base === key).length;
            if (alike > 0) row.key += " " + (alike + 1);
            rows.push(row);
        }
        return row;
    }

    // A result `Box<K>` in a class where `K` stands for its bound is a choice for the bound. `Box<K extends "a" ? A : B>` is
    // none: a condition can have another side for the bound than for what fits it.
    settled(type, generics) {
        const target = this.#declared(type);
        if (target === null || target === type) return type;
        const given = this.#arguments(type), made = given.map(item => generics.row(item)?.type ?? item);
        return made.every((item, index) => item === given[index]) ? type : instantiate(this.checker, target, target.typeParameters, made);
    }

    // `base` is the key of its types, and `key` is another one if two rows have the same.
    #row(type, behind) {
        const base = this.#key(type);
        return { type, behind, text: this.#text(type), key: base, base };
    }

    // The same choice whichever way it was written first: `any` is `unknown`, or what the bare name has there.
    #usual(type) {
        const own = type.target.typeParameters, usual = this.#arguments(this.bare(type)), given = this.#arguments(type);
        const made = given.map((item, index) => this.#same(item, usual[index]) ? usual[index]
            : item.flags & F.Any && bound(this.checker, own[index]) === undefined ? this.checker.getUnknownType() : item);
        return made.every((item, index) => item === given[index]) ? type : instantiate(this.checker, type.target, own, made);
    }

    #behind(type) {
        const usual = this.#arguments(this.bare(type)), own = this.#arguments(type);
        const last = own.findLastIndex((item, index) => !this.#same(item, usual[index]));
        const name = own.slice(0, last + 1).map(item => "_" + this.#short(item)).join("");
        return name.length > longest ? "_other" : name;
    }

    #short(type) {
        const word = words.find(([flags]) => type.flags & flags);
        if (word !== undefined) return word[1];
        if (type.isStringLiteral() || type.isNumberLiteral() || type.flags & F.BooleanLiteral) return String(type.value ?? type.intrinsicName).replaceAll(/[^\w$]/g, "_");
        if (this.checker.isTupleType(type)) return "tuple";
        if (this.checker.isArrayType(type)) return this.#short(this.checker.getTypeArguments(type)[0]) + "_list";
        if (type.symbol?.flags & (S.Class | S.Interface)) return type.symbol.name + (this.#declared(type) === null ? "" : this.#behind(type));
        if (type.aliasSymbol !== undefined && type.aliasTypeArguments === undefined) return type.aliasSymbol.name;
        if (type.isUnion()) return "union";
        return type.getCallSignatures().length > 0 ? "function" : "object";
    }

    // Whether a type has too many types inside of each other. A class whose member has a larger choice of the same class
    // would have no end.
    endless(type) { return this.#deeper(type, 0, new Map()); }

    // Whether a type at this level has one below the last level. `seen` has the lowest level at which each type was looked at.
    #deeper(type, level, seen) {
        if (level > deepest) return true;
        if ((seen.get(type) ?? -1) >= level) return false;
        seen.set(type, level);
        if (type.isUnionOrIntersection()) return type.types.some(item => this.#deeper(item, level, seen));
        return (type.flags & F.Object) !== 0 && this.#inside(type).some(item => this.#deeper(item, level + 1, seen));
    }

    // The types that the text of a type shows: its arguments, or the members of one without a name.
    #inside(type) {
        const { checker } = this, given = type.target === undefined ? [] : checker.getTypeArguments(type), own = item => checker.getTypeOfSymbol(item);
        if (given.length > 0) return given.slice(0, type.target.typeParameters?.length);
        if (type.symbol !== undefined && type.symbol.flags & (S.Class | S.Interface)) return [];
        return [...type.getCallSignatures().flatMap(row => [row.getReturnType(), ...row.parameters.map(own)]), ...checker.getPropertiesOfType(type).map(own)];
    }
}
