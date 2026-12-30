import { reduce } from "../../src/signatures/relations/reduction.js";
import { AliasHeader } from "../../src/signatures/types/publication.js";
import { kindApplication } from "../../src/types/domains/domains.js";
import { Forms } from "../../src/signatures/relations/form.js";
import { Sides } from "../../src/signatures/relations/counterpart.js";
import { spelling, type DeclarationId } from "../../src/names/declarations/declaration.js";
import { resolveHeaders } from "../../src/signatures/headers/headers.js";
import { IdList } from "../../src/base/identity/list.js";
import { CoreCatalog } from "../../src/names/declarations/core.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { Closure } from "../../src/names/bindings/closure.js";
import { bindProject, Bindings } from "../../src/names/resolution/scopes.js";
import { Error, is, move, type borrow, type owned, type mut, type uint32 } from "../../src/platform/core.js";
import type { InputBytes } from "../../src/platform/input.js";
import { createList } from "../../src/platform/list.js";
import { SourceProject, type Progress } from "../../src/project/project.js";
import { Headers, Members } from "../../src/signatures/contracts/completed.js";
import { Impossible, Invalid, Proven, Undecided, Question, prove } from "../../src/signatures/relations/conditions.js";
import { fieldOn, meetsFields } from "../../src/signatures/relations/shape-bounds.js";
import { SignatureFormation } from "../../src/signatures/types/annotations.js";
import { ClassHeader, Declarations, FieldHeader } from "../../src/signatures/types/publication.js";
import type { ThreadClaim } from "../../src/signatures/types/threads.js";
import { ModuleKey } from "../../src/source/project.js";
import { ProjectLimits, AnalysisLimits, EvaluationLimits, SourceLimits } from "../../src/source/limits.js";
import { Field } from "../../src/syntax/nodes/declaration.js";
import type { NodeId } from "../../src/syntax/nodes/node.js";
import {
    kindAbsence,
    kindBoolean,
    kindFloat64,
    kindInt32,
    kindNominal,
    kindString,
} from "../../src/types/domains/domains.js";
import { Assumption } from "../../src/types/formation/bounds.js";
import { Types } from "../../src/types/formation/formation.js";
import { valueMode } from "../../src/types/rows/origins.js";
import { RecordFields } from "../../src/types/rows/records.js";
import {
    Capability,
    Equal,
    Either,
    Together,
    Fields,
    noArguments,
    type TypeId,
    type TypeRow,
} from "../../src/types/rows/type-rows.js";

class Input {
    readonly bindings: Bindings;
    reports: Reports;

    constructor(bindings: owned<Bindings>, reports: owned<Reports>) {
        this.bindings = move(bindings);
        this.reports = move(reports);
    }
}

function readSource(bytes: owned<InputBytes>): Input {
    let project = new SourceProject(false);
    project.input.limit().source = new SourceLimits(16, 0xffff_ffff, 1000000, 1000);
    project.input.limit().analysis = new AnalysisLimits(128, 100000000, 1000);
    project.input.limit().evaluation = new EvaluationLimits(10000, 128, 100000);
    project.input.module(new ModuleKey("app", "entry.ts", 0), move(bytes), false);
    project.input.root(new ModuleKey("app", "entry.ts", 0));
    const progress = project.finish();
    if (progress === null) {
        throw new Error("Finished project");
    }
    return bindInput(move(progress));
}

function bindInput(progress: owned<Progress>): Input {
    let reports = move(progress.reports);
    progress.reports = null;
    if (reports === null) {
        throw new Error("Admission failed");
    }
    const problems = move(progress.problems);
    progress.problems = null;
    if (problems === null || problems.stopped()) {
        throw new Error("Admission reports");
    }
    reports.continueBytes(move(problems).takeBytes());
    let closure = new Closure();
    const items = progress.collection.admitted.take();
    const syntax = progress.collection.discovery.close(
        progress.collection.admitted.catalog,
        progress.collection.admitted.paths,
        closure,
        move(items),
        reports,
    );
    if (syntax === null) {
        throw new Error("Discovery failed");
    }
    const bindings = bindProject(move(syntax), closure, reports);
    if (!is<Bindings>(bindings)) {
        throw new Error("Binding failed");
    }
    return new Input(move(bindings), move(reports));
}

function pair(a: TypeId, b: TypeId): IdList<TypeRow> {
    let args = new IdList<TypeRow>();
    args.append(a);
    args.append(b);
    return move(args);
}

function join(types: mut<Types>, a: TypeId, b: TypeId, both: boolean): TypeId {
    const terms = types.list(pair(a, b));
    return both ? types.predicate(new Together(terms)) : types.predicate(new Either(terms));
}

function equal(types: mut<Types>, type: TypeId): TypeId {
    return types.predicate(new Equal(type));
}

function cases(bindings: Bindings, headers: mut<Headers>, mode: uint32, reports: mut<Reports>): boolean {
    const owner = bindings.declarationAt(0);
    const site = bindings.definition(owner);
    const x = headers.editTypes().parameter(owner, 0);
    const y = headers.editTypes().parameter(owner, 1);
    const number = headers.editTypes().primitive(kindInt32);
    const decimal = headers.editTypes().primitive(kindFloat64);
    const text = headers.editTypes().primitive(kindString);
    const booleanType = headers.editTypes().primitive(kindBoolean);
    const a = equal(headers.editTypes(), number);
    const b = equal(headers.editTypes(), decimal);
    const c = equal(headers.editTypes(), text);
    const d = equal(headers.editTypes(), booleanType);
    const ab = join(headers.editTypes(), a, b, false);
    const ba = join(headers.editTypes(), b, a, false);
    const cd = join(headers.editTypes(), c, d, false);
    const dc = join(headers.editTypes(), d, c, false);
    let goal = ba;
    let actual = x;
    if (mode === 0 || mode === 1 || mode === 2 || mode === 3 || mode === 4) {
        headers.editTypes().bounds.assume(x, new Assumption(ab, site));
    }
    if (mode === 1) {
        goal = join(headers.editTypes(), ba, c, false);
    }
    if (mode === 2) {
        goal = join(headers.editTypes(), a, c, false);
    }
    if (mode === 3 || mode === 4) {
        headers.editTypes().bounds.assume(x, new Assumption(cd, site));
        if (mode === 3) {
            goal = join(headers.editTypes(), ba, dc, true);
        } else {
            const ac = join(headers.editTypes(), a, c, true);
            const ad = join(headers.editTypes(), a, d, true);
            const bc = join(headers.editTypes(), b, c, true);
            const bd = join(headers.editTypes(), b, d, true);
            const left = join(headers.editTypes(), ac, ad, false);
            const right = join(headers.editTypes(), bc, bd, false);
            goal = join(headers.editTypes(), left, right, false);
        }
    }
    if (mode === 5) {
        const xy = equal(headers.editTypes(), y);
        headers.editTypes().bounds.assume(x, new Assumption(xy, site));
        headers.editTypes().bounds.assume(y, new Assumption(a, site));
        goal = a;
    }
    if (mode === 6) {
        const xy = equal(headers.editTypes(), y);
        const yx = equal(headers.editTypes(), x);
        headers.editTypes().bounds.assume(x, new Assumption(xy, site));
        headers.editTypes().bounds.assume(y, new Assumption(yx, site));
        goal = a;
    }
    if (mode === 7) {
        actual = text;
    }
    if (mode === 8) {
        actual = number;
    }
    if (mode === 9) {
        const stored = headers.editTypes().union(pair(number, decimal), reports, bindings.syntax().span(site));
        if (stored === null) {
            return false;
        }
        actual = stored;
    }
    if (mode === 12) {
        const stored = headers.editTypes().union(pair(x, y), reports, bindings.syntax().span(site));
        const nonNull = new CoreCatalog().lookup("NonNull");
        if (stored === null || nonNull === null) {
            return false;
        }
        actual = stored;
        goal = headers.editTypes().predicate(new Capability(nonNull));
        const first = headers.types().member(stored, 0);
        const second = headers.types().member(stored, 1);
        const forward = equal(headers.editTypes(), second);
        const back = equal(headers.editTypes(), first);
        // The first visit to second needs the active first goal. Its
        // independent proof becomes available before the next visit.
        headers.editTypes().bounds.assume(first, new Assumption(forward, site));
        headers.editTypes().bounds.assume(second, new Assumption(back, site));
        headers.editTypes().bounds.assume(first, new Assumption(goal, site));
    }
    if (mode === 13) {
        headers.editTypes().bounds.assume(x, new Assumption(a, site));
        headers.editTypes().bounds.seal(null);
        const limits = new ProjectLimits(
            new SourceLimits(1, 10000, 10000, 100),
            new AnalysisLimits(512, 1, 100),
            new EvaluationLimits(0, 0, 0),
        );
        let limited = new Reports(limits, new Counter(budgetWork, 1));
        const refused = prove(bindings, headers, new Question(x, a, noArguments, site), limited);
        return is<Invalid>(refused) && limited.stopped() && limited.refusedDimension() !== null;
    }
    headers.editTypes().bounds.seal(null);
    const answer = prove(bindings, headers, new Question(actual, goal, noArguments, site), reports);
    if (reports.hasErrors() || is<Invalid>(answer)) {
        return false;
    }
    if (mode === 2 || mode === 4 || mode === 6) {
        return is<Undecided>(answer);
    }
    if (mode === 7 || mode === 9) {
        return is<Impossible>(answer);
    }
    return is<Proven>(answer);
}

function record(types: mut<Types>, item: TypeId, reports: mut<Reports>, bindings: Bindings, site: NodeId): TypeId {
    let fields = new RecordFields();
    fields.append("n", item);
    const row = types.record(fields, reports, bindings.syntax().span(site));
    if (row === null) {
        throw new Error("Record formation");
    }
    return row;
}

function fieldCase(source: mut<Input>, mode: uint32): boolean {
    const bindings: borrow<Bindings> = source.bindings;
    const owner = bindings.declarationAt(0);
    const field = bindings.fieldAt(owner, 0);
    const site = bindings.definition(field);
    const data = bindings.syntax().production(site);
    if (!is<Field>(data)) {
        return false;
    }
    let types = new Types();
    let rows = new Declarations(bindings.count());
    const nominal = types.nominal(owner, new IdList<TypeRow>(), kindNominal);
    const text = types.primitive(kindString);
    const nil = types.primitive(kindAbsence);
    const nullable = types.union(pair(text, nil), source.reports, bindings.syntax().span(site));
    if (nullable === null) {
        return false;
    }
    rows.publish(owner, new ClassHeader(nominal, 1, false, null));
    rows.publish(field, new FieldHeader(owner, text, valueMode, data, false));
    const variables = bindings.declarationAt(2);
    const x = types.parameter(variables, 0);
    const capture = types.parameter(variables, 1);
    const upper = record(types, mode === 10 ? text : nullable, source.reports, bindings, site);
    const fact = types.predicate(new Fields(upper));
    types.bounds.assume(x, new Assumption(fact, site));
    types.bounds.seal(null);
    const actual = types.union(pair(nominal, x), source.reports, bindings.syntax().span(site));
    if (actual === null) {
        return false;
    }
    const wanted = record(types, text, source.reports, bindings, site);
    const pattern = record(types, capture, source.reports, bindings, site);
    const condition = types.predicate(new Fields(pattern));
    let names = new IdList<TypeRow>();
    names.append(capture);
    const captures = types.list(names);
    let formation = new SignatureFormation(bindings.syntax().count());
    let members = new Members();
    let claims = createList<ThreadClaim>();
    let headers = new Headers(types, rows, formation, members, claims);
    const read = fieldOn(bindings, headers, actual, "n");
    const meets = meetsFields(bindings, headers, actual, wanted);
    const answer = prove(bindings, headers, new Question(actual, condition, captures, site), source.reports);
    if (source.reports.hasErrors() || is<Invalid>(answer)) {
        return false;
    }
    if (mode === 11) {
        return read === null && !meets && !is<Proven>(answer);
    }
    return (
        read !== null &&
        read.type.same(text) &&
        meets &&
        is<Proven>(answer) &&
        answer.bindings.count === 1 &&
        headers.types().argument(answer.bindings, 0).same(text)
    );
}

function declared(input: mut<Input>, mode: uint32): boolean {
    const bindings: borrow<Bindings> = input.bindings;
    let types = new Types();
    let rows = new Declarations(bindings.count());
    let formation = new SignatureFormation(bindings.syntax().count());
    const owner = bindings.declarationAt(0);
    if (input.reports.hasErrors()) {
        throw new Error("Names rejected the declaration");
    }
    if (!formation.binders(bindings, owner, types, input.reports)) {
        throw new Error("Rejected binder formation");
    }
    if (!formation.declareKinds(bindings, owner, types, input.reports) || input.reports.hasErrors()) {
        throw new Error("Rejected binder kinds");
    }
    if (!formation.declareConditions(bindings, owner, types, input.reports) || input.reports.hasErrors()) {
        throw new Error("Rejected binder premises");
    }
    if (!formation.sealConditions(bindings, types, input.reports) || input.reports.hasErrors()) {
        throw new Error("Failed to seal binder premises");
    }
    const u = types.parameter(owner, 0);
    const role = new CoreCatalog().lookup("Send");
    if (role === null) {
        return false;
    }
    const predicate = types.predicate(new Capability(role));
    const site = bindings.nameNode(mode === 15 ? bindings.declarationAt(1) : owner);
    let members = new Members();
    let claims = createList<ThreadClaim>();
    let headers = new Headers(types, rows, formation, members, claims);
    const result = prove(bindings, headers, new Question(u, predicate, noArguments, site), input.reports);
    if (input.reports.hasErrors() || is<Invalid>(result)) {
        throw new Error("Invalid proof on formed premises");
    }
    return mode === 14 ? is<Proven>(result) : is<Undecided>(result);
}

export function exercise(bytes: owned<InputBytes>, mode: uint32): boolean {
    let input = readSource(move(bytes));
    if (mode >= 14) {
        return declared(input, mode);
    }
    if (mode === 10 || mode === 11) {
        return fieldCase(input, mode);
    }
    let types = new Types();
    let rows = new Declarations(input.bindings.count());
    let formation = new SignatureFormation(input.bindings.syntax().count());
    let members = new Members();
    let claims = createList<ThreadClaim>();
    let headers = new Headers(types, rows, formation, members, claims);
    return cases(input.bindings, headers, mode, input.reports);
}

export function checkHeader(bytes: owned<InputBytes>): string {
    let input = readSource(move(bytes));
    if (input.reports.hasErrors()) {
        return input.reports.latestCode().name;
    }
    let tasks = resolveHeaders(input.bindings, input.reports);
    if (tasks !== null && !input.reports.hasErrors() && !input.reports.stopped()) {
        if (!tasks.settle(input.bindings, input.reports) && !input.reports.hasErrors()) {
            throw new Error("Failed to settle a written application without a finding");
        }
    }
    if (input.reports.stopped()) {
        throw new Error("Unexpected stopped declaration");
    }
    return input.reports.hasErrors() ? input.reports.latestCode().name : "accepted";
}

export function compareDeclarations(bytes: owned<InputBytes>): boolean {
    let input = readSource(move(bytes));
    const bindings: borrow<Bindings> = input.bindings;
    let tasks = resolveHeaders(bindings, input.reports);
    if (tasks === null || !tasks.settle(bindings, input.reports) || input.reports.hasErrors()) {
        throw new Error("Comparison needs two well-formed signatures");
    }
    let common: DeclarationId | null = null;
    let target: DeclarationId | null = null;
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        const name = spelling(bindings.syntax(), bindings.nameNode(id));
        if (name === "commonSide") {
            common = id;
        }
        if (name === "targetSide") {
            target = id;
        }
    }
    if (common === null || target === null) {
        throw new Error("Missing comparison subject");
    }
    let headers = tasks.view();
    let forms = new Forms(input.reports);
    const sides = new Sides(bindings, headers);
    const same = is<ClassHeader>(headers.at(common))
        ? forms.parameters(sides, common, target)
        : forms.callable(sides, common, target);
    const match = same && forms.excluded(bindings, headers) === null;
    if (input.reports.hasErrors() || input.reports.stopped()) {
        throw new Error("Comparison stopped");
    }
    return match;
}

export function checkReduction(bytes: owned<InputBytes>): string {
    let input = readSource(move(bytes));
    const bindings: borrow<Bindings> = input.bindings;
    let tasks = resolveHeaders(bindings, input.reports);
    if (tasks === null || !tasks.settle(bindings, input.reports) || input.reports.hasErrors()) {
        return input.reports.hasErrors() ? input.reports.latestCode().name : "incomplete";
    }
    let headers = tasks.view();
    let actual: TypeId | null = null;
    let expected: TypeId | null = null;
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const id = bindings.declarationAt(i);
        const name = spelling(bindings.syntax(), bindings.nameNode(id));
        if (name !== "Result" && name !== "Expected") {
            continue;
        }
        const header = headers.at(id);
        if (!is<AliasHeader>(header)) {
            throw new Error("No type for the alias");
        }
        const template: TypeId = header.target;
        if (name === "Expected") {
            expected = template;
        } else {
            const site = bindings.nameNode(id);
            const term = headers.subjectAt(bindings, site, template);
            actual = reduce(bindings, headers, term, bindings.syntax().span(site), input.reports);
        }
    }
    if (input.reports.hasErrors()) {
        return input.reports.latestCode().name;
    }
    if (actual === null) {
        throw new Error("Missing alias reduction without a finding");
    }
    if (headers.types().kind(actual).same(kindApplication)) {
        return "open";
    }
    return expected !== null && actual.same(expected) ? "equal" : "different";
}
