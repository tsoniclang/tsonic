import type { CoreDeclaration } from "../names/core.js";
import { type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { type Kind, kindAbsence, kindAtomic, kindError, kindList, kindMutex, kindPosition, kindRegExp, kindMatch, kindShared, kindString, kindUnion,
    kindWeak, lengthVaries, hasElements, hasEntries, kindMap } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { type BuiltIn, builtAdd, builtAfter, builtAt16, builtByteCount, builtCharacterCount, builtClear, builtCode, builtCompare,
    builtContains, builtCount, builtEnd, builtEndsWith, builtErrorText, builtFind, builtFindLast, builtFromBytes, builtFromCode,
    builtIsEmpty, builtJoin, builtLoad, builtLock, builtLower, builtNext, builtOffset16, builtParse, builtPop, builtPrevious,
    builtRemove, builtReserve, builtResize, builtSlice, builtSplit, builtStart, builtStartsWith, builtStore, builtToBytes,
    builtTrim, builtUpgrade, builtUpper, builtWeaken, builtPart, builtPut, builtGet, builtReplace, builtTake, builtHas,
    builtInclude, builtExclude, builtTest, builtMatch, builtMatches, builtSwap, builtSwapAll, builtRewrite, builtRewriteAll,
    builtDivide, builtMatchText, builtMatchStart, builtMatchEnd, builtGroup, builtGroupStart, builtGroupEnd, builtNamed,
    builtNamedStart, builtNamedEnd } from "../types/operations.js";
import type { TypeId } from "../types/type-rows.js";

// A type as a member of a library type sees it.
class Shape implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Shape): boolean { return this.label === other.label; }
}

export type { Shape };

export const shapeNothing = new Shape("nothing");
// What is inside of the receiver: the element of a list, the value in a map, the payload of a `Shared`.
export const shapeInside = new Shape("inside");
// The key of a map or a set.
export const shapeKey = new Shape("key");
// The number type in front of the member.
export const shapeNumber = new Shape("number");
export const shapeCount = new Shape("count");
export const shapeOrder = new Shape("order");
export const shapeTruth = new Shape("truth");
export const shapeText = new Shape("text");
export const shapePosition = new Shape("position");
export const shapePattern = new Shape("pattern");
export const shapeMatch = new Shape("match");
export const shapeMatches = new Shape("matches");
// A function from a match to a text.
export const shapeRewriter = new Shape("rewriter");
export const shapeTexts = new Shape("texts");
export const shapeBytes = new Shape("bytes");
export const shapeByteView = new Shape("byte view");
// A part of the receiver.
export const shapeSlice = new Shape("slice");
export const shapeOwner = new Shape("owner");
export const shapeObserver = new Shape("observer");
export const shapeGuard = new Shape("guard");

// What a member gives. `absent` says that it can give `null` as well.
export class Result implements ImplicitlyCopyable {
    readonly shape: Shape;
    readonly absent: boolean;

    constructor(shape: Shape, absent: boolean) {
        this.shape = shape;
        this.absent = absent;
    }
}

const nothing = new Result(shapeNothing, false);
const count = new Result(shapeCount, false);
const truth = new Result(shapeTruth, false);
const text = new Result(shapeText, false);
const maybeText = new Result(shapeText, true);
const place = new Result(shapePosition, false);
const maybePlace = new Result(shapePosition, true);

// How often a member is given something.
class Takes implements ImplicitlyCopyable {
    readonly required: uint32;
    readonly first: Shape | null;
    readonly second: Shape | null;

    constructor(required: uint32, first: Shape | null, second: Shape | null) {
        this.required = required;
        this.first = first;
        this.second = second;
    }
}

const none = new Takes(0, null, null);
const element = new Takes(1, shapeInside, null);
const number = new Takes(1, shapeCount, null);
const key = new Takes(1, shapeKey, null);
const entry = new Takes(2, shapeKey, shapeInside);
const texts = new Takes(1, shapeText, null);
const swapping = new Takes(2, shapePattern, shapeText);
const rewriting = new Takes(2, shapePattern, shapeRewriter);

// An operation and what it is given.
export class Form implements ImplicitlyCopyable {
    readonly operation: BuiltIn;
    private readonly takes: Takes;

    constructor(operation: BuiltIn, takes: Takes) {
        this.operation = operation;
        this.takes = takes;
    }

    // The number of inputs that a call with this many should have.
    expects(written: uint32): uint32 {
        const all: uint32 = this.takes.second !== null ? 2 : this.takes.first !== null ? 1 : 0;
        if (written < this.takes.required) return this.takes.required;
        return written > all ? all : written;
    }

    input(position: uint32): Shape | null { return position === 0 ? this.takes.first : this.takes.second; }
}

// A member of a type of the language.
export class Offer implements ImplicitlyCopyable {
    readonly form: Form;
    // The same member for another type of one input. Both have as many inputs, and the same result.
    readonly other: Form | null;
    // A property is read without a call.
    readonly property: boolean;
    readonly result: Result;

    constructor(form: Form, other: Form | null, property: boolean, result: Result) {
        this.form = form;
        this.other = other;
        this.property = property;
        this.result = result;
    }
}

function method(operation: BuiltIn, takes: Takes, result: Result): Offer { return new Offer(new Form(operation, takes), null, false, result); }
function property(operation: BuiltIn, result: Result): Offer { return new Offer(new Form(operation, none), null, true, result); }

// The type of what is written decides which one it is.
function either(form: Form, other: Form, result: Result): Offer { return new Offer(form, other, false, result); }

function absent(types: Types, type: TypeId): boolean {
    if (!types.kind(type).same(kindUnion)) return types.kind(type).same(kindAbsence);
    for (let position: uint32 = 0; position < types.alternativeCount(type); position += 1) {
        if (types.kind(types.alternative(type, position)).same(kindAbsence)) return true;
    }
    return false;
}

// `pop` would give `null` for two reasons if an element can be `null`.
function ofList(types: Types, inside: TypeId, name: string): Offer | null {
    if (name === "add") return method(builtAdd, element, nothing);
    if (name === "pop") return absent(types, inside) ? null : method(builtPop, none, new Result(shapeInside, true));
    if (name === "remove") return method(builtRemove, number, new Result(shapeInside, false));
    if (name === "clear") return method(builtClear, none, nothing);
    if (name === "reserve") return method(builtReserve, number, nothing);
    return name === "resize" ? method(builtResize, new Takes(2, shapeCount, shapeInside), nothing) : null;
}

// What an array, a list and a slice have in common.
function ofElements(types: Types, type: TypeId, name: string): Offer | null {
    const kind = types.kind(type);
    if (name === "slice") return method(builtPart, new Takes(1, shapeCount, shapeCount), new Result(shapeSlice, false));
    if (!lengthVaries(kind)) return null;
    if (name === "count") return property(builtCount, count);
    const element = types.argument(type, 0);
    if (name === "join" && types.kind(element).same(kindString)) return method(builtJoin, texts, text);
    return kind.same(kindList) ? ofList(types, element, name) : null;
}

// A value that can be `null` would not say whether there was an entry.
function ofMap(types: Types, inside: TypeId, name: string): Offer | null {
    if (name === "set") return method(builtPut, entry, nothing);
    if (absent(types, inside)) return null;
    if (name === "get") return method(builtGet, key, new Result(shapeInside, true));
    if (name === "replace") return method(builtReplace, entry, new Result(shapeInside, true));
    return name === "remove" ? method(builtTake, key, new Result(shapeInside, true)) : null;
}

function ofEntries(types: Types, type: TypeId, name: string): Offer | null {
    if (name === "count") return property(builtCount, count);
    if (name === "has") return method(builtHas, key, truth);
    if (name === "clear") return method(builtClear, none, nothing);
    if (name === "reserve") return method(builtReserve, number, nothing);
    if (types.kind(type).same(kindMap)) return ofMap(types, types.argument(type, 1), name);
    if (name === "add") return method(builtInclude, key, truth);
    return name === "remove" ? method(builtExclude, key, truth) : null;
}

function ofText(name: string): Offer | null {
    if (name === "isEmpty") return property(builtIsEmpty, truth);
    if (name === "byteCount") return property(builtByteCount, count);
    if (name === "characterCount") return property(builtCharacterCount, count);
    if (name === "start") return property(builtStart, place);
    if (name === "end") return property(builtEnd, place);
    if (name === "compare") return method(builtCompare, texts, new Result(shapeOrder, false));
    if (name === "contains") return method(builtContains, texts, truth);
    if (name === "startsWith") return method(builtStartsWith, texts, truth);
    if (name === "endsWith") return method(builtEndsWith, texts, truth);
    if (name === "split") {
        return either(new Form(builtSplit, texts), new Form(builtDivide, new Takes(1, shapePattern, null)), new Result(shapeTexts, false));
    }
    if (name === "replace") return either(new Form(builtSwap, swapping), new Form(builtRewrite, rewriting), text);
    if (name === "replaceAll") return either(new Form(builtSwapAll, swapping), new Form(builtRewriteAll, rewriting), text);
    if (name === "trim") return method(builtTrim, none, text);
    if (name === "upper") return method(builtUpper, none, text);
    if (name === "lower") return method(builtLower, none, text);
    if (name === "toBytes") return method(builtToBytes, none, new Result(shapeBytes, false));
    if (name === "find") return method(builtFind, new Takes(1, shapeText, shapePosition), maybePlace);
    if (name === "findLast") return method(builtFindLast, texts, maybePlace);
    if (name === "slice") return method(builtSlice, new Takes(1, shapePosition, shapePosition), text);
    if (name === "offset16") return method(builtOffset16, new Takes(1, shapePosition, null), count);
    return name === "at16" ? method(builtAt16, number, maybePlace) : null;
}

function ofPosition(name: string): Offer | null {
    if (name === "after") return method(builtAfter, texts, maybePlace);
    if (name === "next") return method(builtNext, none, maybePlace);
    if (name === "previous") return method(builtPrevious, none, maybePlace);
    return name === "code" ? property(builtCode, new Result(shapeCount, true)) : null;
}

function ofPattern(name: string): Offer | null {
    if (name === "test") return method(builtTest, texts, truth);
    if (name === "find") return method(builtMatch, new Takes(1, shapeText, shapePosition), new Result(shapeMatch, true));
    return name === "findAll" ? method(builtMatches, texts, new Result(shapeMatches, false)) : null;
}

// A group has a number, and some have a name.
function ofGroup(byNumber: BuiltIn, byName: BuiltIn, result: Result): Offer {
    return either(new Form(byNumber, number), new Form(byName, texts), result);
}

function ofMatch(name: string): Offer | null {
    if (name === "text") return property(builtMatchText, text);
    if (name === "start") return property(builtMatchStart, place);
    if (name === "end") return property(builtMatchEnd, place);
    if (name === "group") return ofGroup(builtGroup, builtNamed, maybeText);
    if (name === "groupStart") return ofGroup(builtGroupStart, builtNamedStart, maybePlace);
    return name === "groupEnd" ? ofGroup(builtGroupEnd, builtNamedEnd, maybePlace) : null;
}

function ofResource(kind: Kind, name: string): Offer | null {
    if (kind.same(kindShared)) return name === "weak" ? method(builtWeaken, none, new Result(shapeObserver, false)) : null;
    if (kind.same(kindWeak)) return name === "upgrade" ? method(builtUpgrade, none, new Result(shapeOwner, true)) : null;
    if (kind.same(kindMutex)) return name === "lock" ? method(builtLock, none, new Result(shapeGuard, false)) : null;
    if (kind.same(kindError)) return name === "message" ? property(builtErrorText, text) : null;
    if (!kind.same(kindAtomic)) return null;
    if (name === "load") return method(builtLoad, none, new Result(shapeInside, false));
    return name === "store" ? method(builtStore, element, nothing) : null;
}

// The member of a value with this name.
export function offered(types: Types, type: TypeId, name: string): Offer | null {
    const kind = types.kind(type);
    if (kind.same(kindString)) return ofText(name);
    if (kind.same(kindPosition)) return ofPosition(name);
    if (kind.same(kindRegExp)) return ofPattern(name);
    if (kind.same(kindMatch)) return ofMatch(name);
    if (hasElements(kind)) return ofElements(types, type, name);
    if (hasEntries(kind)) return ofEntries(types, type, name);
    return ofResource(kind, name);
}

// The member behind the name of a type, such as `int32.parse`.
export function offeredByName(owner: CoreDeclaration, name: string): Offer | null {
    if (owner.isScalar()) return name === "parse" ? method(builtParse, texts, new Result(shapeNumber, true)) : null;
    if (name === "fromCode") return method(builtFromCode, number, maybeText);
    return name === "fromBytes" ? method(builtFromBytes, new Takes(1, shapeByteView, null), maybeText) : null;
}
