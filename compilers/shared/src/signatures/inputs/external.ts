import { StaticInput, ValueInput } from "../../types/formation/bounds.js";
import { AboveMinimum, None, Required, Residual } from "../../source/conditions.js";
import { beside } from "../../names/declarations/declaration.js";
// The contract of an external operation: what is stated about its declaration, and the careful value for everything else.
import { issueEXTERNAL01, issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import {
    systemContract,
    CallRule,
    CallTiming,
    OperationPlatform,
    DeviceOperation,
    ExternalRules,
    Failures,
    ForeignLink,
    InputRules,
    OperationRule,
    OperationSupport,
    ParameterRule,
    Passing,
    PlaceRule,
} from "../../source/external.js";
import {
    Accepts,
    AllowedNumber,
    AllowedText,
    AllowedTruth,
    type AllowedValue,
    AnyThread,
    BoundedInput,
    boundReceiver,
    ByteCount,
    ForeignFact,
    calledDuring,
    calledForeign,
    calledLater,
    calledOverlapping,
    calledRepeated,
    CallerExecutor,
    CallbackExecutor,
    CallTime,
    DeviceFact,
    Ends,
    Escapes,
    Fails,
    InputThread,
    Keeps,
    MarkerFact,
    FixedValue,
    NoResultCalls,
    ofClass,
    ProgramThread,
    Reenters,
    Requires,
    RuntimeRole,
    type Statement,
    type Subject,
    HiddenStorage,
    subjectInput,
    subjectReceiver,
    subjectResult,
    subjectType,
    subjectWhole,
    Writes,
    writesContents,
    writesNothing,
    writesWhole,
    roleTargetLinux,
    roleTaskSuspend,
    roleFailureClaim,
    roleSimdStore,
} from "../../source/facts.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Item } from "../../source/items.js";
import type { Span } from "../../source/span.js";
import { parameters, typeParameterCount } from "../../names/bindings/inputs.js";
import { boundedSignature, type ExternalHead } from "./bounded.js";
import { RuntimeSignature, runtimeEffects, callbackContexts } from "./runtime.js";
import { resultWithoutSource, returnsInput } from "./origins.js";
import { lendsStorage, Supply } from "./supply.js";
import {
    type Kind,
    kindBoolean,
    kindNever,
    kindSlice,
    kindString,
    kindCallable,
    kindUInt32,
    kindUInt64,
    kindUInt8,
    kindFloat16,
    kindBFloat16,
    kindUnion,
    kindVoid,
    numeric,
} from "../../types/domains/domains.js";
import { SourceText } from "../../platform/text.js";
import { numberIn, signedInteger } from "../../types/domains/numbers.js";
import type { Types } from "../../types/formation/formation.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

// Part 14. A partial link must never disappear into an ordinary external declaration.
class Link {
    symbol: string | null;
    archive: string | null;

    constructor() {
        this.symbol = null;
        this.archive = null;
    }

    learn(this: mut<Link>, fact: ForeignFact): void {
        if (fact.name === "foreignSymbol") {
            this.symbol = fact.value;
        } else {
            this.archive = fact.value;
        }
    }

    stated(): boolean {
        return this.symbol !== null || this.archive !== null;
    }

    checked(): ForeignLink | null {
        const symbol = this.symbol;
        const archive = this.archive;
        if (symbol === null || archive === null) {
            return null;
        }
        return new ForeignLink(symbol, archive);
    }
}

// What is stated about the operation as a whole.
class Whole {
    link: Link;
    fixed: boolean;
    runtime: RuntimeRole | null;
    noResultCalls: boolean;
    needsExecutor: boolean;
    reenters: boolean | null;
    device: boolean;
    role: string | null;
    feature: string | null;
    place: boolean;
    body: string | null;
    fails: boolean;
    execution: boolean | null;
    close: boolean | null;
    ends: boolean | null;
    requires: Requires | null;
    statedRequires: boolean;
    independent: boolean | null;
    // The input on whose thread it has to be called.
    thread: uint32 | null;

    constructor(item: Item) {
        this.link = new Link();
        this.fixed = false;
        this.runtime = null;
        this.noResultCalls = false;
        this.needsExecutor = false;
        this.reenters = null;
        this.device = false;
        this.role = null;
        this.feature = null;
        this.place = false;
        this.body = null;
        this.fails = true;
        this.execution = null;
        this.close = null;
        this.ends = null;
        this.requires = null;
        this.statedRequires = false;
        this.independent = null;
        this.thread = null;
        for (let position: uint32 = 0; position < item.count(); position += 1) {
            const row = item.at(position);
            const fact = row.fact;
            if (!row.subject.same(subjectWhole)) {
                continue;
            }
            if (is<MarkerFact>(fact) && fact.key === "markerSite") {
                this.fails = false;
                this.requires = new Requires(new None());
                this.independent = true;
            }
            if (is<DeviceFact>(fact)) {
                if (fact.name === "device") {
                    this.device = fact.value === "yes";
                } else if (fact.name === "deviceRole") {
                    this.role = fact.value;
                } else if (fact.name === "deviceBody") {
                    this.body = fact.value;
                } else if (fact.name === "deviceFeature") {
                    this.feature = fact.value;
                } else if (fact.name === "devicePlace") {
                    this.place = fact.value === "yes";
                }
            } else if (is<ForeignFact>(fact)) {
                this.link.learn(fact);
            } else if (is<RuntimeRole>(fact)) {
                this.runtime = fact;
            } else if (is<FixedValue>(fact)) {
                this.fixed = true;
            } else if (is<NoResultCalls>(fact)) {
                this.noResultCalls = true;
            } else if (is<CallerExecutor>(fact)) {
                this.needsExecutor = true;
            } else if (is<Reenters>(fact)) {
                this.reenters = fact.possible;
            } else if (is<Fails>(fact)) {
                if (fact.name === "fails") {
                    this.fails = fact.possible;
                } else if (fact.name === "failslater") {
                    this.execution = fact.possible;
                } else {
                    this.close = fact.possible;
                }
            } else if (is<Ends>(fact)) {
                this.ends = fact.possible;
            } else if (is<Requires>(fact)) {
                this.requires = fact;
                this.statedRequires = true;
            } else if (is<AnyThread>(fact)) {
                this.independent = true;
            } else if (is<ProgramThread>(fact)) {
                this.independent = false;
            } else if (is<InputThread>(fact)) {
                this.independent = false;
                this.thread = fact.position;
            }
        }
        if (this.requires === null && item.place.start === null) {
            this.requires = new Requires(new Required());
        }
    }

    receiverRule(
        bindings: Bindings,
        types: Types,
        head: ExternalHead,
        item: Item,
        copied: boolean,
    ): ParameterRule | null {
        if (head.receiver === null) {
            return null;
        }
        let stated = new Stated(item, subjectReceiver, 0);
        const requires = this.requires;
        const lends =
            copied &&
            (stated.escapes ?? false) &&
            requires !== null &&
            is<Residual>(requires.premise()) &&
            lendsStorage(bindings, types, head);
        return rule(types, new Input(head.signature, null, head.receiver, this.fails, copied && !lends), move(stated));
    }
}

// All rows of one place about its calls. Nothing is true if the function is never called.
class Calls implements ImplicitlyCopyable {
    readonly during: boolean;
    readonly later: boolean;
    readonly foreign: boolean;
    readonly overlapping: boolean;
    readonly repeated: boolean;

    constructor(during: boolean, later: boolean, foreign: boolean, overlapping: boolean, repeated: boolean) {
        this.repeated = repeated;
        this.during = during;
        this.later = later;
        this.foreign = foreign;
        this.overlapping = overlapping;
    }

    consistent(): boolean {
        return this.during || this.later || !(this.repeated || this.foreign || this.overlapping);
    }

    and(time: CallTime): Calls {
        return new Calls(
            this.during || time.same(calledDuring),
            this.later || time.same(calledLater),
            this.foreign || time.same(calledForeign),
            this.overlapping || time.same(calledOverlapping),
            this.repeated || time.same(calledRepeated),
        );
    }
}

const noCalls = new Calls(false, false, false, false, false);

// What is stated about one input.
class Stated {
    executor: CallbackExecutor | null;
    bound: BoundedInput | null;
    byteCount: uint32 | null;
    writes: Writes | null;
    keeps: boolean | null;
    escapes: boolean | null;
    accepts: Accepts | null;
    calls: Calls | null;
    requires: Requires | null;
    values: List<AllowedValue>;

    constructor(item: Item, subject: Subject, input: uint32) {
        this.executor = null;
        this.bound = null;
        this.byteCount = null;
        this.writes = null;
        this.keeps = null;
        this.escapes = null;
        this.accepts = null;
        this.calls = null;
        this.requires = null;
        this.values = createList<AllowedValue>();
        for (let position: uint32 = 0; position < item.count(); position += 1) {
            const row = item.at(position);
            if (row.subject.same(subject) && row.position === input) {
                this.learn(row);
            }
        }
    }

    private learn(this: mut<Stated>, row: Statement): void {
        const fact = row.fact;
        if (is<BoundedInput>(fact)) {
            this.bound = fact;
        } else if (is<CallbackExecutor>(fact)) {
            this.executor = fact;
        } else if (is<Writes>(fact)) {
            this.writes = fact;
        } else if (is<ByteCount>(fact)) {
            this.byteCount = fact.position;
        } else if (is<Keeps>(fact)) {
            this.keeps = fact.possible;
        } else if (is<Escapes>(fact)) {
            this.escapes = fact.result;
        } else if (is<Accepts>(fact)) {
            this.accepts = fact;
        } else if (is<CallTime>(fact)) {
            this.calls = (this.calls ?? noCalls).and(fact);
        } else if (is<Requires>(fact)) {
            this.requires = fact;
        } else if (is<AllowedText | AllowedTruth | AllowedNumber>(fact)) {
            appendRow<AllowedValue>(this.values, fact);
        }
    }

    // Without a statement the functions of the input can be called at any time and on every thread.
    called(input: boolean): CallRule {
        const bound = this.bound;
        if (bound !== null) {
            const worker = bound.same(boundReceiver);
            return new CallRule(true, new CallTiming(worker, false), null, false, worker);
        }
        const calls = this.calls;
        const accepts = this.accepts;
        if (calls !== null && !calls.during && !calls.later) {
            return new CallRule(true, new CallTiming(false, false), null, false, false);
        }
        const stated = calls !== null || accepts !== null;
        if (calls === null) {
            return new CallRule(
                stated,
                new CallTiming(false, false),
                "nothing says when and where it calls a function that it gets: calls is missing",
                false,
                false,
            );
        }
        if (calls.foreign) {
            const native = accepts !== null && accepts.errors && !accepts.passes && !accepts.kernel;
            const allowed = input && native && !calls.repeated && !calls.overlapping;
            const reason = allowed
                ? null
                : "a call on another thread requires a single owned input with native failure handling";
            return new CallRule(true, new CallTiming(calls.later, calls.overlapping), reason, false, allowed);
        }
        if (accepts !== null && accepts.kernel) {
            return new CallRule(true, new CallTiming(false, false), null, true, false);
        }
        // For executor-free retirement the selected suppliers must prove this promise.
        const local = this.executor !== null && !(this.executor.owner ?? true);
        const errors = accepts !== null && accepts.errors;
        return new CallRule(
            true,
            new CallTiming(calls.later, calls.overlapping),
            errors || local ? null : "a function that must not fail is not supported yet",
            false,
            false,
        );
    }
}

function fits(kind: Kind, value: AllowedValue): boolean {
    if (is<AllowedText>(value)) {
        return kind.same(kindString);
    }
    if (is<AllowedTruth>(value)) {
        return kind.same(kindBoolean);
    }
    const domain = numeric(kind);
    return domain !== null && numberIn(new SourceText(value.value, 0), domain) !== null;
}

function has(types: Types, type: TypeId, value: AllowedValue): boolean {
    if (!types.kind(type).same(kindUnion)) {
        return fits(types.kind(type), value);
    }
    for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
        if (fits(types.kind(types.alternative(type, arm)), value)) {
            return true;
        }
    }
    return false;
}

function signed(kind: Kind): boolean {
    const domain = numeric(kind);
    return domain !== null && signedInteger(domain);
}

// One input of the operation, or its receiver.
class Input implements ImplicitlyCopyable {
    readonly signature: TypeId;
    // Null for the receiver.
    readonly position: uint32 | null;
    readonly access: PassingMode;
    // The operation can fail.
    readonly fails: boolean;
    // It is copied when it is given.
    readonly plain: boolean;

    constructor(signature: TypeId, position: uint32 | null, access: PassingMode, fails: boolean, plain: boolean) {
        this.signature = signature;
        this.position = position;
        this.access = access;
        this.fails = fails;
        this.plain = plain;
    }

    // The type of a receiver is its class, and no statement asks for it.
    has(types: Types, value: AllowedValue): boolean {
        const position = this.position;
        return position !== null && has(types, types.parameterType(this.signature, position), value);
    }

    counts(types: Types): boolean {
        const position = this.position;
        return position !== null && signed(types.kind(types.parameterType(this.signature, position)));
    }
}

function allIndependent(item: Item, count: uint32, receiver: boolean): boolean {
    if (receiver && (new Stated(item, subjectReceiver, 0).escapes ?? true)) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (new Stated(item, subjectInput, i).escapes ?? true) {
            return false;
        }
    }
    return true;
}

// Whether the statements about one input fit its type and each other.
function agrees(types: Types, input: Input, stated: Stated): boolean {
    const access = input.access;
    const bound = stated.bound;
    if (bound !== null) {
        if (
            stated.calls !== null ||
            stated.accepts !== null ||
            stated.writes !== null ||
            stated.keeps !== null ||
            stated.byteCount !== null ||
            stated.requires !== null ||
            rowCount(stated.values) !== 0 ||
            returnsInput(types, input.signature, input.position)
        ) {
            return false;
        }
        return !(stated.escapes ?? false);
    }
    if ((stated.keeps ?? false) && !access.owned()) {
        return false;
    }
    const out = returnsInput(types, input.signature, input.position);
    const lent = access.mutable() || (!access.owned() && !input.plain);
    if (stated.escapes === null ? lent || out : stated.escapes !== out) {
        return false;
    }
    if (stated.requires !== null && is<AboveMinimum>(stated.requires.premise()) && !input.counts(types)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(stated.values); i += 1) {
        if (!input.has(types, rowAt(stated.values, i))) {
            return false;
        }
    }
    const calls = stated.calls;
    const accepts = stated.accepts;
    if (input.position === null) {
        return calls === null && accepts === null;
    }
    if (calls !== null && !calls.consistent()) {
        return false;
    }
    if (
        types.callableOnce(types.parameterType(input.signature, input.position)) &&
        (calls === null || calls.repeated || calls.overlapping || (!access.owned() && (calls.during || calls.later)))
    ) {
        return false;
    }
    if (accepts !== null && accepts.kernel) {
        if (calls === null || !calls.during || !calls.repeated || calls.later || calls.foreign || calls.overlapping) {
            return false;
        }
        if (access.mutable() || (stated.keeps ?? false) || (stated.escapes ?? false)) {
            return false;
        }
        const type = types.parameterType(input.signature, input.position);
        return (
            types.kind(type).same(kindCallable) &&
            types.parameterCount(type) === 1 &&
            types.kind(types.resultType(type)).same(kindVoid)
        );
    }
    if (accepts !== null && accepts.passes && !input.fails) {
        return false;
    }
    if (calls === null || !calls.later) {
        return true;
    }
    return access.owned() && (stated.keeps ?? true);
}

// A slice lends its elements. The caller need not have a place for a new range.
function rule(types: Types, input: Input, stated: owned<Stated>): ParameterRule | null {
    if (!agrees(types, input, stated)) {
        return null;
    }
    const access = input.access;
    const slot = input.position;
    const slice = slot !== null && types.kind(types.parameterType(input.signature, slot)).same(kindSlice);
    const limit = !access.mutable() ? writesNothing : slice ? writesContents : writesWhole;
    const writes = stated.writes ?? new Writes(limit, input.fails ? limit : writesNothing);
    if (!limit.changes() && (writes.success.changes() || writes.error.changes())) {
        return null;
    }
    if (!limit.whole() && (writes.success.whole() || writes.error.whole())) {
        return null;
    }
    if (!input.fails && writes.error.changes()) {
        return null;
    }
    const retained =
        access.owned() &&
        stated.bound === null &&
        (stated.keeps ?? true) &&
        (stated.accepts === null || !stated.accepts.kernel);
    const condition = stated.requires === null ? null : stated.requires.premise();
    const called = stated.called(true);
    const every = rowCount(stated.values) === 0;
    const empty = createList<AllowedValue>();
    const values = move(stated.values);
    stated.values = move(empty);
    return new ParameterRule(
        writes,
        new Passing(retained, input.plain, stated.byteCount, stated.bound, stated.executor),
        condition,
        called,
        every ? null : move(values),
    );
}

// Statements about the whole or about inputs that this operation does not have.
function placed(item: Item, count: uint32, generic: uint32, method: boolean): boolean {
    for (let position: uint32 = 0; position < item.count(); position += 1) {
        const row = item.at(position);
        const fact = row.fact;
        if (is<RuntimeRole>(fact) && fact.type) {
            return false;
        }
        if (
            (is<DeviceFact>(fact) && !fact.forOperation()) ||
            ofClass(fact) ||
            (row.subject.same(subjectReceiver) && !method)
        ) {
            return false;
        }
        if (row.subject.same(subjectType)) {
            if (is<HiddenStorage>(fact) || row.position >= generic) {
                return false;
            }
            continue;
        }
        // How many places the result has is known when all headers are.
        if (row.subject.same(subjectInput) && row.position >= count) {
            return false;
        }
        if (is<InputThread>(fact) && fact.position >= count) {
            return false;
        }
    }
    return true;
}

// The places of the result with a statement. Null if the work is refused.
function placeRules(item: Item, none: boolean, reports: mut<Reports>, site: Span): List<PlaceRule> | null {
    let rules = createList<PlaceRule>();
    let known = new PairIndex();
    for (let position: uint32 = 0; position < item.count(); position += 1) {
        const row = item.at(position);
        if (!row.subject.same(subjectResult) || known.insert(row.position, 0, 0) !== null) {
            continue;
        }
        if (!reports.admitWork(chargeHeaders, item.count(), site)) {
            return null;
        }
        const stated = new Stated(item, subjectResult, row.position);
        if (
            (stated.calls !== null && !stated.calls.consistent()) ||
            (none &&
                (stated.accepts !== null || (stated.calls !== null && (stated.calls.during || stated.calls.later))))
        ) {
            reports.report(Finding.plain(issueEXTERNAL02, site, null));
            return null;
        }
        appendRow(rules, new PlaceRule(row.position, stated.called(false)));
    }
    return move(rules);
}

// Device roles tell the emitter which operands and type arguments it may use.
function deviceRule(whole: Whole, head: ExternalHead, types: Types, arity: uint32): boolean {
    const role = whole.role;
    if (
        whole.body !== null &&
        (!whole.device ||
            head.receiver === null ||
            (role !== null && role !== "barrier") ||
            !types.resultBinding(head.signature).access.value())
    ) {
        return false;
    }
    if (!whole.device) {
        return role === null && whole.feature === null && !whole.place;
    }
    if (whole.fails) {
        return false;
    }
    if (role === null) {
        return true;
    }
    const count = types.parameterCount(head.signature);
    if (role === "has" || role === "fail") {
        if (count !== 1 || !types.kind(types.parameterType(head.signature, 0)).same(kindString)) {
            return false;
        }
        const result = types.kind(types.resultType(head.signature));
        return role === "has" ? result.same(kindBoolean) : result.same(kindVoid);
    }
    if (role === "shared") {
        if (
            head.receiver === null ||
            count !== 0 ||
            arity !== 2 ||
            !is<ValueInput>(types.bounds.domain(head.declaration, 0))
        ) {
            return false;
        }
        const size = types.bounds.domain(head.declaration, 1);
        return is<StaticInput>(size) && types.kind(size.domain).same(kindUInt32);
    }
    if (role === "atomic" || role === "atomicBits") {
        return head.receiver !== null && head.owner !== null && types.argumentCount(head.owner) !== 0;
    }
    if (role === "read" || role === "write" || role === "cells") {
        return count !== 0;
    }
    return true;
}

// A marker describes one constant signature. It cannot also state facts about a runtime operation.
function markerSignature(item: Item, head: ExternalHead, types: Types, arity: uint32): boolean {
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        if (is<MarkerFact>(item.at(i).fact) !== item.marker()) {
            return false;
        }
    }
    if (!item.marker()) {
        return true;
    }
    if (
        item.place.start === null ||
        head.owner !== null ||
        arity !== 0 ||
        !types.kind(types.resultType(head.signature)).same(kindVoid)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < types.parameterCount(head.signature); i += 1) {
        const kind = types.kind(types.parameterType(head.signature, i));
        if (!kind.same(kindString) && !kind.same(kindBoolean) && !kind.numeric()) {
            return false;
        }
    }
    return true;
}

function scalar(type: Kind): boolean {
    return type.numeric() && !type.same(kindFloat16) && !type.same(kindBFloat16);
}

function foreignSignature(whole: Whole, head: ExternalHead, types: Types, arity: uint32): boolean {
    const result = types.kind(types.resultType(head.signature));
    const requires = whole.requires;
    return (
        !whole.device &&
        whole.runtime === null &&
        head.owner === null &&
        head.receiver === null &&
        arity === 0 &&
        !whole.fails &&
        whole.execution === null &&
        whole.close === null &&
        whole.independent !== null &&
        whole.thread === null &&
        !(whole.reenters ?? true) &&
        requires !== null &&
        is<Residual>(requires.premise()) &&
        (result.same(kindVoid) || scalar(result)) &&
        types.resultBinding(head.signature).access.value()
    );
}

// Counted ranges have the same contract in a native file, platform description or archive.
function linkedInput(types: Types, input: Input, stated: Stated, linked: boolean, unsafeCall: boolean): boolean {
    if (!linked && stated.byteCount === null) {
        return true;
    }
    const slot = input.position;
    if (slot === null || stated.calls !== null || stated.accepts !== null || input.access.owned()) {
        return false;
    }
    const type = types.parameterType(input.signature, slot);
    const bytes = stated.byteCount;
    if (bytes === null) {
        return input.access.read() && scalar(types.kind(type));
    }
    if (
        !unsafeCall ||
        bytes >= types.parameterCount(input.signature) ||
        bytes === slot ||
        !types.parameterAccess(input.signature, bytes).read() ||
        !types.kind(types.parameterType(input.signature, bytes)).same(kindUInt64) ||
        !types.kind(type).same(kindSlice) ||
        !types.kind(types.argument(type, 0)).same(kindUInt8) ||
        (stated.escapes ?? true)
    ) {
        return false;
    }
    const writes = stated.writes;
    return input.access.read() || (writes !== null && writes.success.changes() && !writes.error.changes());
}

// A reader can expose only a total, effect-free static operation of its exact closed owner as a value.
function fixedMember(whole: Whole, bindings: Bindings, head: ExternalHead, types: Types, item: Item): boolean {
    if (!whole.fixed) {
        return true;
    }
    const syntax = bindings.syntax();
    const node = bindings.definition(head.declaration);
    const owner = head.owner;
    if (
        owner === null ||
        head.receiver !== null ||
        !beside(syntax.production(node)) ||
        types.open(owner) ||
        typeParameterCount(syntax, node) !== 0 ||
        bindings.siblings(head.declaration).count() !== 1 ||
        !syntax.fileOf(node).parsed.unit().described() ||
        item.place.start === null
    ) {
        return false;
    }
    const signature = head.signature;
    if (
        types.parameterCount(signature) !== 0 ||
        !types.resultType(signature).same(owner) ||
        !types.resultBinding(signature).access.value()
    ) {
        return false;
    }
    const requires = whole.requires;
    if (
        whole.fails ||
        (whole.reenters ?? true) ||
        !(whole.independent ?? false) ||
        !(whole.ends ?? true) ||
        requires === null ||
        requires.premise() !== null ||
        whole.link.stated() ||
        whole.runtime !== null ||
        whole.noResultCalls ||
        whole.device ||
        whole.execution !== null ||
        whole.close !== null
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const row = item.at(i);
        if (!row.subject.same(subjectWhole) || is<MarkerFact | DeviceFact>(row.fact)) {
            return false;
        }
    }
    return true;
}

function operationEffects(whole: Whole, ends: boolean | null, link: ForeignLink | null): OperationRule {
    const unsupported: string | null =
        whole.thread !== null
            ? "a function that belongs to the thread of an input is not supported yet"
            : whole.independent === null
              ? "the native declaration does not state a calling thread"
              : null;
    // Project a premise for the call only. The reader's evidence stays
    // unknown for provider comparison and cannot validate a platform role.
    const condition = (whole.requires ?? new Requires(new Required())).premise();
    const device = whole.device ? new DeviceOperation(whole.role, whole.feature, whole.place, whole.body) : null;
    const support = new OperationSupport(
        whole.statedRequires,
        is<Residual>(condition) ? condition.text : null,
        unsupported,
        link,
        whole.fixed,
    );
    const failures = new Failures(whole.fails, whole.execution, whole.close);
    const platform = new OperationPlatform(device, whole.runtime, whole.noResultCalls, whole.needsExecutor);
    return new OperationRule(failures, ends, whole.independent ?? false, support, platform);
}

function acceptsInput(types: Types, input: Input, item: Item, whole: Whole, residual: boolean): ParameterRule | null {
    const slot = input.position;
    if (slot === null) {
        throw new Error("Missing input position");
    }
    let stated = new Stated(item, subjectInput, slot);
    const calls = stated.calls;
    if (
        !linkedInput(types, input, stated, whole.link.stated(), residual) ||
        (whole.device && calls !== null && calls.later)
    ) {
        return null;
    }
    const accepted = rule(types, input, move(stated));
    const runtime = whole.runtime;
    if (accepted === null || runtime === null) {
        return move(accepted);
    }
    if (accepted.condition !== null || accepted.limited()) {
        return null;
    }
    if (input.access.owned() && accepted.retained !== (!roleTaskSuspend.same(runtime) || slot !== 0)) {
        return null;
    }
    if (
        input.access.mutable() &&
        (accepted.normal.changes() !== (roleSimdStore.same(runtime) || roleFailureClaim.same(runtime)) ||
            accepted.normal.whole() ||
            accepted.failure.changes())
    ) {
        return null;
    }
    return move(accepted);
}

function invalidContract(reports: mut<Reports>, site: Span): ExternalRules | null {
    reports.report(Finding.plain(issueEXTERNAL02, site, null));
    return null;
}

function validPlatform(whole: Whole): boolean {
    if (whole.needsExecutor && (whole.device || whole.link.stated() || whole.fixed)) {
        return false;
    }
    if (!whole.link.stated() && whole.runtime === null && !whole.device && !whole.fixed) {
        return true;
    }
    return whole.independent !== null && whole.requires !== null;
}

function statedOf(bindings: Bindings, head: ExternalHead, types: Types, reports: mut<Reports>): ExternalRules | null {
    const syntax = bindings.syntax();
    const node = bindings.definition(head.declaration);
    const signature = head.signature;
    const position = syntax.items.placed(node.position);
    const site = syntax.span(node);
    if (position === null) {
        reports.report(Finding.plain(issueEXTERNAL01, site, null));
        return null;
    }
    const item = syntax.items.at(position);
    const list = parameters(syntax, node);
    if (list === null) {
        throw new Error("Expected external routine");
    }
    const count = types.parameterCount(signature);
    if (!reports.admitWork(chargeHeaders, count + 1, site) || !reports.admitWork(chargeHeaders, item.count(), site)) {
        return null;
    }
    if (resultWithoutSource(bindings, node) && !allIndependent(item, count, head.receiver !== null)) {
        return invalidContract(reports, site);
    }
    const whole = new Whole(item);
    const link = whole.link.checked();
    const requires = whole.requires;
    if (
        !validPlatform(whole) ||
        !callbackContexts(types, head, item) ||
        (roleTargetLinux.same(whole.runtime) && !systemContract(item))
    ) {
        return invalidContract(reports, site);
    }
    if (whole.independent === null && item.place.start === null) {
        reports.report(Finding.plain(issueEXTERNAL01, site, null));
        return null;
    }
    const result = types.resultType(signature);
    const ends = types.open(result) ? whole.ends : !types.kind(result).same(kindNever);
    const arity = typeParameterCount(syntax, node);
    if (
        !placed(item, count, arity, head.receiver !== null) ||
        (requires !== null && is<AboveMinimum>(requires.premise())) ||
        (whole.link.stated() && (link === null || !foreignSignature(whole, head, types, arity))) ||
        !boundedSignature(bindings, types, head, item, reports) ||
        !fixedMember(whole, bindings, head, types, item) ||
        !markerSignature(item, head, types, arity) ||
        !deviceRule(whole, head, types, arity) ||
        (whole.ends !== null && ends !== null && whole.ends !== ends)
    ) {
        return invalidContract(reports, site);
    }
    let rules = createList<ParameterRule>();
    let valid = true;
    const copied = head.owner !== null && supportsCopy(types, head.owner, implicitCopy, reports, site);
    const receiver = whole.receiverRule(bindings, types, head, item, copied);
    if (receiver === null && head.receiver !== null) {
        return invalidContract(reports, site);
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const type = types.parameterType(signature, slot);
        const plain = supportsCopy(types, type, implicitCopy, reports, site);
        if (reports.stopped()) {
            return null;
        }
        const input = new Input(signature, slot, types.parameterAccess(signature, slot), whole.fails, plain);
        const accepted = acceptsInput(types, input, item, whole, requires !== null && is<Residual>(requires.premise()));
        if (accepted === null) {
            const parameter = syntax.child(node, list.first + slot);
            if (!reports.report(Finding.plain(issueEXTERNAL02, syntax.span(parameter), site))) {
                return null;
            }
            valid = false;
        } else {
            appendRow(rules, move(accepted));
        }
    }
    const places = placeRules(item, whole.noResultCalls, reports, site);
    if (!valid || places === null) {
        return null;
    }
    const effects = operationEffects(whole, ends, link);
    const key = whole.runtime;
    if (key !== null) {
        const shape = new RuntimeSignature(key, head.declaration, signature, result, arity);
        if (
            whole.thread !== null ||
            !runtimeEffects(key, effects, whole.reenters) ||
            !shape.matches(bindings, types, head.owner, head.receiver, item)
        ) {
            return invalidContract(reports, site);
        }
    }
    return new ExternalRules(
        item.id,
        item.place.start !== null,
        effects,
        move(receiver),
        new InputRules(move(rules), move(places)),
    );
}
// The contract of a declaration, or null with a finding.
export function contractOf(
    bindings: Bindings,
    head: ExternalHead,
    types: Types,
    reports: mut<Reports>,
): ExternalRules | null {
    const rules = statedOf(bindings, head, types, reports);
    if (rules === null) {
        return null;
    }
    const site = bindings.syntax().span(bindings.definition(head.declaration));
    const lender = rules.receiver === null || rules.receiver.plain ? null : head.receiver;
    const supplied = new Supply(head.signature, lender, site).complete(types, reports);
    if (supplied === null) {
        return null;
    }
    if (supplied) {
        return move(rules);
    }
    reports.report(Finding.plain(issueEXTERNAL02, site, null));
    return null;
}
