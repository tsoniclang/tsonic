import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import { mutablePassing, ownedPassing, type PassingMode, readPassing } from "./type-rows.js";

// What an operation does with the elements of the list, or with the values of the map, that is its first input.
class ElementUse implements ImplicitlyCopyable {
    // The last input goes into an element.
    readonly adds: boolean;
    // The result was an element.
    readonly takes: boolean;
    // Some elements are released when the operation has ended.
    readonly releases: boolean;
    // `null` as the result says that there was no element.
    readonly misses: boolean;

    constructor(adds: boolean, takes: boolean, releases: boolean, misses: boolean) {
        this.adds = adds;
        this.takes = takes;
        this.releases = releases;
        this.misses = misses;
    }
}

export type { ElementUse };

const noElements = new ElementUse(false, false, false, false);

class Effect implements ImplicitlyCopyable {
    // The number of inputs from which on it can fail, or zero if it cannot.
    readonly failsWith: uint32;
    // Whether the inputs go into new shared storage.
    readonly stores: boolean;
    // The result is a loan of what the first input refers to, with the access of that input.
    readonly lends: boolean;
    readonly elements: ElementUse;

    constructor(failsWith: uint32, stores: boolean, lends: boolean, elements: ElementUse) {
        this.failsWith = failsWith;
        this.stores = stores;
        this.lends = lends;
        this.elements = elements;
    }
}

const harmless = new Effect(0, false, false, noElements);
const fallible = new Effect(1, false, false, noElements);
const storing = new Effect(0, true, false, noElements);
const lending = new Effect(2, false, true, noElements);
const adding = new Effect(0, false, false, new ElementUse(true, false, false, false));
const clearing = new Effect(0, false, false, new ElementUse(false, false, true, false));

// How the inputs are passed. Without a receiver the first written input is the first one here.
class Inputs implements ImplicitlyCopyable {
    private readonly first: PassingMode;
    private readonly second: PassingMode;
    private readonly third: PassingMode;

    constructor(first: PassingMode, second: PassingMode, third: PassingMode) {
        this.first = first;
        this.second = second;
        this.third = third;
    }

    at(position: uint32): PassingMode { return position === 0 ? this.first : position === 1 ? this.second : this.third; }
}

const given = new Inputs(ownedPassing, ownedPassing, ownedPassing);
const reading = new Inputs(readPassing, readPassing, readPassing);
const readingValue = new Inputs(readPassing, ownedPassing, ownedPassing);
const changing = new Inputs(mutablePassing, ownedPassing, ownedPassing);
// The key of a map is only read.
const searching = new Inputs(mutablePassing, readPassing, ownedPassing);
const filling = new Inputs(mutablePassing, ownedPassing, readPassing);

class Family implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Family): boolean { return this.label === other.label; }
}

const familyResource = new Family("resource");
export const familyList = new Family("list");
export const familyText = new Family("text");
export const familyMap = new Family("map");

// An operation of a type that the language has. Typing, core and a backend name it by its constant.
class BuiltIn implements ImplicitlyCopyable {
    readonly label: string;
    readonly family: Family;
    readonly inputs: Inputs;
    readonly effect: Effect;

    constructor(label: string, family: Family, inputs: Inputs, effect: Effect) {
        this.label = label;
        this.family = family;
        this.inputs = inputs;
        this.effect = effect;
    }

    same(other: BuiltIn): boolean { return this.label === other.label; }

    // Whether a call with this number of inputs can fail.
    fails(inputs: uint32): boolean { return this.effect.failsWith !== 0 && inputs >= this.effect.failsWith; }
}

export type { BuiltIn };

export const builtShared = new BuiltIn("create Shared", familyResource, given, storing);
export const builtAtomic = new BuiltIn("create Atomic", familyResource, given, storing);
export const builtMutex = new BuiltIn("create Mutex", familyResource, given, storing);
export const builtError = new BuiltIn("create Error", familyResource, given, harmless);
export const builtErrorText = new BuiltIn("error text", familyResource, reading, harmless);
export const builtWeaken = new BuiltIn("weaken", familyResource, reading, harmless);
export const builtUpgrade = new BuiltIn("upgrade", familyResource, reading, harmless);
export const builtLoad = new BuiltIn("load", familyResource, reading, harmless);
export const builtStore = new BuiltIn("store", familyResource, readingValue, harmless);
export const builtLock = new BuiltIn("lock", familyResource, reading, fallible);

export const builtCount = new BuiltIn("count", familyList, reading, harmless);
export const builtAdd = new BuiltIn("add", familyList, changing, adding);
export const builtPop = new BuiltIn("pop", familyList, changing, new Effect(0, false, false, new ElementUse(false, true, false, true)));
export const builtRemove = new BuiltIn("remove", familyList, changing, new Effect(1, false, false, new ElementUse(false, true, false, false)));
export const builtClear = new BuiltIn("clear", familyList, changing, clearing);
export const builtReserve = new BuiltIn("reserve", familyList, changing, harmless);
export const builtResize = new BuiltIn("resize", familyList, filling, new Effect(0, false, false, new ElementUse(true, false, true, false)));
// A second input is the start, a third one the end. With one input it is the whole.
export const builtPart = new BuiltIn("part", familyList, readingValue, lending);
export const builtPartToChange = new BuiltIn("part to change", familyList, changing, lending);

export const builtMap = new BuiltIn("create Map", familyMap, given, harmless);
export const builtSet = new BuiltIn("create Set", familyMap, given, harmless);
// Only typing has this one. In core it is a `Find` and `found`.
export const builtHas = new BuiltIn("has", familyMap, reading, harmless);
export const builtGet = new BuiltIn("get", familyMap, reading, new Effect(0, false, false, new ElementUse(false, false, false, true)));
export const builtPut = new BuiltIn("put", familyMap, changing, new Effect(0, false, false, new ElementUse(true, false, true, false)));
export const builtReplace = new BuiltIn("replace", familyMap, changing, new Effect(0, false, false, new ElementUse(true, true, false, true)));
export const builtTake = new BuiltIn("take", familyMap, searching, new Effect(0, false, false, new ElementUse(false, true, false, true)));
export const builtInclude = new BuiltIn("include", familyMap, changing, harmless);
export const builtExclude = new BuiltIn("exclude", familyMap, searching, harmless);
// For an entry, and for a loop over entries.
export const builtFound = new BuiltIn("found", familyMap, given, harmless);
export const builtFirst = new BuiltIn("first", familyMap, reading, harmless);
export const builtFollowing = new BuiltIn("following", familyMap, readingValue, harmless);

export const builtJoin = new BuiltIn("join", familyText, reading, harmless);
export const builtIsEmpty = new BuiltIn("is empty", familyText, reading, harmless);
export const builtByteCount = new BuiltIn("byte count", familyText, reading, harmless);
export const builtCharacterCount = new BuiltIn("character count", familyText, reading, harmless);
export const builtCompare = new BuiltIn("compare", familyText, reading, harmless);
export const builtContains = new BuiltIn("contains", familyText, reading, harmless);
export const builtStartsWith = new BuiltIn("starts with", familyText, reading, harmless);
export const builtEndsWith = new BuiltIn("ends with", familyText, reading, harmless);
export const builtSplit = new BuiltIn("split", familyText, reading, fallible);
export const builtTrim = new BuiltIn("trim", familyText, reading, harmless);
export const builtUpper = new BuiltIn("upper", familyText, reading, harmless);
export const builtLower = new BuiltIn("lower", familyText, reading, harmless);
export const builtToBytes = new BuiltIn("to bytes", familyText, reading, harmless);
export const builtStart = new BuiltIn("start", familyText, reading, harmless);
export const builtEnd = new BuiltIn("end", familyText, reading, harmless);
// With a third input the search begins there, and it fails if that is a position of another text.
export const builtFind = new BuiltIn("find", familyText, reading, new Effect(3, false, false, noElements));
export const builtFindLast = new BuiltIn("find last", familyText, reading, harmless);
export const builtSlice = new BuiltIn("slice", familyText, reading, fallible);
export const builtOffset16 = new BuiltIn("offset 16", familyText, reading, fallible);
export const builtAt16 = new BuiltIn("at 16", familyText, readingValue, harmless);
export const builtAfter = new BuiltIn("after", familyText, reading, harmless);
export const builtNext = new BuiltIn("next", familyText, reading, harmless);
export const builtPrevious = new BuiltIn("previous", familyText, reading, harmless);
export const builtCode = new BuiltIn("code", familyText, reading, harmless);
// The type of the call is the number that this gives.
export const builtParse = new BuiltIn("parse", familyText, reading, harmless);
export const builtFromCode = new BuiltIn("from code", familyText, given, harmless);
export const builtFromBytes = new BuiltIn("from bytes", familyText, reading, harmless);
// For a loop over characters. The numbers are those of the units in which a platform stores a text.
export const builtUnits = new BuiltIn("units", familyText, reading, harmless);
export const builtCodeAt = new BuiltIn("code at", familyText, readingValue, harmless);
export const builtWidth = new BuiltIn("width", familyText, given, harmless);
