// What a target or the author of a native file states about one declaration. The names here are those of the interface.
import { type float64, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { validLabel } from "../platform/strings.js";

// Replacing a location also invalidates facts about its contents.
class Write implements ImplicitlyCopyable {
    private readonly name: string;
    private readonly modifies: boolean;
    private readonly replaces: boolean;

    constructor(name: string, modifies: boolean, replaces: boolean) {
        this.name = name;
        this.modifies = modifies;
        this.replaces = replaces;
    }

    called(name: string): boolean { return this.name === name; }
    changes(): boolean { return this.modifies; }
    whole(): boolean { return this.replaces; }
}

export type { Write };
export const writesNothing = new Write("none", false, false);
export const writesContents = new Write("contents", true, false);
export const writesWhole = new Write("replace", true, true);

function writeNamed(name: string): Write | null {
    if (writesNothing.called(name)) return writesNothing;
    if (writesContents.called(name)) return writesContents;
    return writesWhole.called(name) ? writesWhole : null;
}

export class Subject implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) { this.name = name; }
    called(name: string): boolean { return this.name === name; }
    same(other: Subject): boolean { return this.name === other.name; }
}

export const subjectWhole = new Subject("whole");
export const subjectReceiver = new Subject("receiver");
export const subjectInput = new Subject("input");
// An input of a function that the operation gives.
export const subjectResult = new Subject("result");

// Null for a subject about which nothing can be stated yet.
export function subjectNamed(name: string): Subject | null {
    if (subjectWhole.called(name)) return subjectWhole;
    if (subjectReceiver.called(name)) return subjectReceiver;
    if (subjectInput.called(name)) return subjectInput;
    return subjectResult.called(name) ? subjectResult : null;
}

export class Fails implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) { this.possible = possible; }
}

export class Ends implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) { this.possible = possible; }
}

export class Reenters implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) { this.possible = possible; }
}

export class Keeps implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) { this.possible = possible; }
}

// The loan of an input ends with the call, or is a part of the result.
export class Escapes implements ImplicitlyCopyable {
    readonly result: boolean;
    constructor(result: boolean) { this.result = result; }
}

// What happens to an error of a function that is passed.
export class Accepts implements ImplicitlyCopyable {
    readonly errors: boolean;
    // The error comes out of this operation.
    readonly passes: boolean;

    constructor(errors: boolean, passes: boolean) {
        this.errors = errors;
        this.passes = passes;
    }
}

export class Writes implements ImplicitlyCopyable {
    readonly success: Write;
    readonly error: Write;

    constructor(success: Write, error: Write) {
        this.success = success;
        this.error = error;
    }
}

// When and where a function that is passed is called. A place has one row for each time, or only the row `calledNever`.
export class CallTime implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) { this.name = name; }
    called(name: string): boolean { return this.name === name; }
    same(other: CallTime): boolean { return this.name === other.name; }
}

export const calledNever = new CallTime("never");
export const calledDuring = new CallTime("during");
export const calledLater = new CallTime("later");
// No rule asks for it yet.
const calledRepeated = new CallTime("repeated");
export const calledForeign = new CallTime("foreign");
export const calledOverlapping = new CallTime("overlapping");

export function callTimeNamed(name: string): CallTime | null {
    if (calledNever.called(name)) return calledNever;
    if (calledDuring.called(name)) return calledDuring;
    if (calledLater.called(name)) return calledLater;
    if (calledRepeated.called(name)) return calledRepeated;
    if (calledForeign.called(name)) return calledForeign;
    return calledOverlapping.called(name) ? calledOverlapping : null;
}

// The smallest number of the type is excluded.
export class AboveMinimum implements ImplicitlyCopyable {}

// A condition that only the author of the program can check.
export class Residual implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) { this.text = text; }
}

export type Condition = AboveMinimum | Residual | null;

export class Requires implements ImplicitlyCopyable {
    readonly condition: Condition;
    constructor(condition: Condition) { this.condition = condition; }
}

export class AnyThread implements ImplicitlyCopyable {}
export class ProgramThread implements ImplicitlyCopyable {}

export class InputThread implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
}

export type ThreadFact = AnyThread | ProgramThread | InputThread;

// What a class of a library is. The rules are in the design of the descriptions.
export class Category implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) { this.name = name; }
    called(name: string): boolean { return this.name === name; }
    same(other: Category): boolean { return this.name === other.name; }
}

export const categoryValue = new Category("value");
export const categoryOwner = new Category("owner");
export const categoryView = new Category("view");
export const categoryHandle = new Category("handle");

function categoryNamed(name: string): Category | null {
    if (categoryValue.called(name)) return categoryValue;
    if (categoryOwner.called(name)) return categoryOwner;
    if (categoryView.called(name)) return categoryView;
    return categoryHandle.called(name) ? categoryHandle : null;
}

// Every copy of the handle names the same object.
export class Identity implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) { this.possible = possible; }
}

// Whether it can go to another thread, or be read there. Null if this depends on a type parameter.
export class Crossing implements ImplicitlyCopyable {
    readonly sends: boolean;
    readonly possible: boolean | null;

    constructor(sends: boolean, possible: boolean | null) {
        this.sends = sends;
        this.possible = possible;
    }
}

// What a value of the class has inside, as far as the rules of loans and threads need it.
export class ContainsNothing implements ImplicitlyCopyable {}

export class ContainsParameter implements ImplicitlyCopyable {
    readonly name: string;
    constructor(name: string) { this.name = name; }
}

export class ContainsLoan implements ImplicitlyCopyable {
    readonly origin: string;
    readonly changes: boolean;

    constructor(origin: string, changes: boolean) {
        this.origin = origin;
        this.changes = changes;
    }
}

export type ClassFact = Category | Identity | Crossing | ContainsNothing | ContainsParameter | ContainsLoan;

// One of the values that an input can have. An input without such a row takes every value.
export class AllowedText implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: string) { this.text = text; }
}

export class AllowedNumber implements ImplicitlyCopyable {
    readonly value: float64;
    constructor(value: float64) { this.value = value; }
}

export class AllowedTruth implements ImplicitlyCopyable {
    readonly value: boolean;
    constructor(value: boolean) { this.value = value; }
}

export type AllowedValue = AllowedText | AllowedNumber | AllowedTruth;

export type Fact = Fails | Ends | Reenters | Keeps | Escapes | Accepts | Writes | CallTime | Requires | AnyThread | ProgramThread
    | InputThread | AllowedText | AllowedNumber | AllowedTruth | ClassFact;

export function ofClass(fact: Fact): boolean {
    return is<Category | Identity | Crossing | ContainsNothing | ContainsParameter | ContainsLoan>(fact);
}

// `position` counts the inputs, or the places of the result, and is 0 for the whole and the receiver.
export class Statement implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly position: uint32;
    readonly fact: Fact;

    constructor(subject: Subject, position: uint32, fact: Fact) {
        this.subject = subject;
        this.position = position;
        this.fact = fact;
    }
}

function truthNamed(value: string): boolean | null {
    if (value === "yes") return true;
    return value === "no" ? false : null;
}

// Whether this can be stated about the subject.
export function fits(subject: Subject, fact: Fact): boolean {
    if (is<Accepts | CallTime>(fact)) return subject.same(subjectInput) || subject.same(subjectResult);
    if (subject.same(subjectResult)) return false;
    if (is<Requires>(fact)) return true;
    if (ofClass(fact)) return subject.same(subjectWhole);
    if (is<Escapes | Writes>(fact)) return !subject.same(subjectWhole);
    return subject.same(is<Fails | Ends | Reenters | AnyThread | ProgramThread | InputThread>(fact) ? subjectWhole : subjectInput);
}

// The facts with one closed value. Null for a name or a value that is not known.
export function factNamed(name: string, value: string): Fact | null {
    if (name === "accepts") {
        if (value === "native") return new Accepts(true, false);
        if (value === "passes") return new Accepts(true, true);
        return value === "no" ? new Accepts(false, false) : null;
    }
    if (name === "escapes") return value === "result" ? new Escapes(true) : value === "no" ? new Escapes(false) : null;
    if (name === "category") return categoryNamed(value);
    const possible = truthNamed(value);
    if (name === "sendable" || name === "shareable") {
        return possible === null && value !== "if" ? null : new Crossing(name === "sendable", possible);
    }
    if (possible === null) return null;
    if (name === "identity") return new Identity(possible);
    if (name === "fails") return new Fails(possible);
    if (name === "ends") return new Ends(possible);
    if (name === "reenters") return new Reenters(possible);
    return name === "keeps" ? new Keeps(possible) : null;
}

export function writesNamed(success: string, error: string): Writes | null {
    const first = writeNamed(success);
    const second = writeNamed(error);
    return first === null || second === null ? null : new Writes(first, second);
}

export function requiresNamed(condition: string, text: string | null): Requires | null {
    if (condition === "text") return text === null || !validLabel(text) ? null : new Requires(new Residual(text));
    if (text !== null) return null;
    if (condition === "nothing") return new Requires(null);
    return condition === "minimum" ? new Requires(new AboveMinimum()) : null;
}

export function containsNamed(part: string, name: string | null, access: string | null): Fact | null {
    if (part === "nothing") return name === null && access === null ? new ContainsNothing() : null;
    if (name === null || !validLabel(name)) return null;
    if (part === "parameter") return access === null ? new ContainsParameter(name) : null;
    if (part !== "loan" || access === null || (access !== "read" && access !== "mut")) return null;
    return new ContainsLoan(name, access === "mut");
}

export function threadNamed(place: string, position: uint32): ThreadFact | null {
    if (place === "input") return new InputThread(position);
    if (position !== 0) return null;
    if (place === "any") return new AnyThread();
    return place === "program" ? new ProgramThread() : null;
}

// Two rows of one kind about one subject contradict each other or repeat themselves. Only values, conditions and the times of calls can be several.
export function sameKind(first: Fact, second: Fact): boolean {
    if (is<Fails>(first)) return is<Fails>(second);
    if (is<Ends>(first)) return is<Ends>(second);
    if (is<Reenters>(first)) return is<Reenters>(second);
    if (is<Keeps>(first)) return is<Keeps>(second);
    if (is<Escapes>(first)) return is<Escapes>(second);
    if (is<Accepts>(first)) return is<Accepts>(second);
    if (is<Writes>(first)) return is<Writes>(second);
    if (is<CallTime>(first)) return is<CallTime>(second) && (first.same(second) || first.same(calledNever) || second.same(calledNever));
    if (is<Requires>(first)) return is<Requires>(second);
    if (is<AnyThread | ProgramThread | InputThread>(first)) return is<AnyThread | ProgramThread | InputThread>(second);
    if (is<Category>(first)) return is<Category>(second);
    if (is<Identity>(first)) return is<Identity>(second);
    if (is<Crossing>(first)) return is<Crossing>(second) && first.sends === second.sends;
    if (is<ContainsNothing>(first)) return is<ContainsNothing | ContainsParameter | ContainsLoan>(second);
    if (is<ContainsParameter>(first)) return is<ContainsNothing>(second) || (is<ContainsParameter>(second) && first.name === second.name);
    if (is<ContainsLoan>(first)) return is<ContainsNothing>(second) || (is<ContainsLoan>(second) && first.origin === second.origin);
    if (is<AllowedText>(first)) return is<AllowedText>(second) && first.text === second.text;
    if (is<AllowedNumber>(first)) return is<AllowedNumber>(second) && first.value === second.value;
    return is<AllowedTruth>(second) && first.value === second.value;
}
