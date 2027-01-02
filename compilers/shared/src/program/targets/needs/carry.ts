import type { PrimitiveWitness } from "../../../types/domains/operators.js";
import type { Demand } from "../../rows/demand.js";
import { ScalarConstant } from "../../../core/storage/constant.js";
import { Call as Invoke, Literal } from "../../../core/bodies/expressions.js";
import type { Child } from "../../../core/bodies/links.js";
import { roleTransfer } from "../../../core/storage/origin.js";
import type { Target } from "../../../core/operations/call.js";
import type { Slot } from "../../../core/storage/slot.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Body, TemplateTypes } from "../../../core/bodies/body.js";
import { familyLoans } from "../family-loans.js";
import { Point } from "../../../core/bodies/structure.js";
import { Uses } from "./uses.js";
import { Arguments, argument, sameSubject, owner } from "./substitution.js";
import { Evaluations, EvaluationUses, type EvaluationUse } from "./evaluations.js";
import { IdList } from "../../../base/identity/list.js";
import type { DeclarationId, Declaration } from "../../../names/declarations/declaration.js";
import {
    type BodyId,
    type ExternalId,
    type InstanceId,
    type ExternalKey,
    InstanceKey,
    OverloadKey,
    RequirementKey,
} from "../../../core/storage/key.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import { SiteCheck, AlwaysCheck, TestOnly } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import { Groups } from "./groups.js";
import { type Needs } from "./sites.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import {
    Error,
    type ImplicitlyCopyable,
    type borrow,
    type origins,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount, popRow, replaceRow } from "../../../platform/list.js";
import {
    type TypeId,
    type TypeRow,
    children,
    singleChild,
    InterfaceType,
    Variable,
} from "../../../types/rows/type-rows.js";
import {
    type Fact,
    type Answer,
    Requirement,
    type Site,
    Choice,
    Copy,
    FieldSite,
    Need,
    Parameter,
    Shape,
    Call,
    type NeedId,
    type RequirementId,
    type Subject,
} from "./need.js";
import type { Range, DeclaredAnswer, Provider } from "./range.js";
import {
    type Supply,
    type Language,
    Terms,
    FromCaller,
    FromTerm,
    Built,
    Supplied,
    Unreachable,
    TestAnswer,
    type Supplier,
} from "./answers.js";
import {
    Work,
    Heads,
    callee,
    Questions,
    fits,
    application,
    applicationArguments,
    mapped,
    implementation,
    bound,
    sameContract,
    carries,
    receiverNames,
    fieldOperation,
    conditional,
    Request,
    include,
    Suppliers,
    MethodInputs,
    methodArguments,
} from "./heads.js";

class Writing implements ImplicitlyCopyable {
    readonly use: NeedId;
    readonly place: DeclarationId;
    readonly subject: Subject;
    readonly previous: uint32;
    constructor(use: NeedId, place: DeclarationId, subject: Subject, previous: uint32) {
        this.use = use;
        this.place = place;
        this.subject = subject;
        this.previous = previous;
    }
}

class Solver {
    private readonly program: borrow<Program, program>;
    readonly needs: borrow<Needs, needs>;
    private readonly methods: MethodInputs;
    tuples: EvaluationUses;
    private work: Work;
    private roots: PairIndex;
    private source: PairIndex;
    private shapes: PairIndex;
    private stack: List<Request>;
    private publishing: boolean;
    heads: Heads;
    facts: origins<Questions, needs>;
    terms: Terms;
    supplied: Suppliers;
    private named: PairIndex;
    private closed: PairIndex;
    private instances: PairIndex;
    private ordinary: PairIndex;
    private growing: PairIndex;
    private answers: List<Supply>;
    private mappedShapes: PairIndex;
    private directShapes: PairIndex;
    private first: Uint32Vector;
    private writings: List<Writing>;
    private typeValues: List<List<Supplier>>;
    private empty: List<Supplier>;
    values: List<List<Supplier>>;

    constructor(program: Program, selected: Selection, needs: Needs, language: Language, groups: Groups) {
        this.program = program;
        this.needs = needs;
        this.methods = new MethodInputs(program);
        this.tuples = new EvaluationUses();
        this.work = new Work(needs.count());
        this.roots = new PairIndex();
        this.source = new PairIndex();
        this.shapes = new PairIndex();
        this.stack = createList<Request>();
        this.publishing = false;
        this.heads = new Heads();
        this.facts = new Questions(program, needs, language);
        this.terms = new Terms();
        this.supplied = new Suppliers();
        this.named = new PairIndex();
        this.closed = new PairIndex();
        this.instances = new PairIndex();
        this.ordinary = new PairIndex();
        this.growing = new PairIndex();
        this.answers = createList<Supply>();
        this.mappedShapes = new PairIndex();
        this.directShapes = new PairIndex();
        this.first = zeros(needs.count());
        this.writings = createList<Writing>();
        this.typeValues = createList<List<Supplier>>();
        this.empty = createList<Supplier>();
        this.values = createList<List<Supplier>>();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            if (selected.facts.index.body(i)) {
                const owner = program.rows.sourceOwner(id);
                if (owner !== null) {
                    const representative = groups.instance(id);
                    this.source.insert(owner.position, 0, representative.position);
                    const key = program.instance(id).application;
                    if (key.owner !== null) {
                        this.shapes.insert(owner.position, key.owner.position, representative.position);
                    }
                }
            }
        }
    }

    // A remapping still names its open constructor. Supply the verified
    // type when the whole substitution is closed, including a whole-term need.
    private image(this: mut<Solver>, wanted: PairIndex, map: Arguments, source: TypeId | null, actual: TypeId): void {
        if (source === null || wanted.lookup(source.position, 0) === null || this.program.types.open(actual)) {
            return;
        }
        const subject = this.terms.substitute(this.program, source, map);
        if (is<Id<TypeRow>>(subject)) {
            if (!this.program.types.open(subject) && !subject.same(actual)) {
                throw new Error("Two closed images for the same substitution");
            }
            return;
        }
        const args: borrow<List<Subject>> = this.terms.at(subject).arguments;
        for (let i: uint32 = 0; i < rowCount(args); i += 1) {
            const value = rowAt(args, i);
            if (!is<Id<TypeRow>>(value) || this.program.types.open(value)) {
                return;
            }
        }
        this.terms.witness(subject, actual);
    }

    indexImages(this: mut<Solver>, program: Program, selected: Selection): void {
        let wanted = new PairIndex();
        for (let i: uint32 = 0; i < this.needs.count(); i += 1) {
            const term = this.needs.at(new Id<Need>(i)).subject;
            if (program.types.open(term) && !is<Variable>(program.types.at(term).shape)) {
                wanted.insert(term.position, 0, 0);
            }
        }
        if (wanted.count() === 0) {
            return;
        }
        const demands: borrow<List<Demand>> = selected.facts.demand;
        for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
            const type = rowAt(demands, i).subject;
            if (!is<Id<TypeRow>>(type) || program.types.open(type) || owner(program, type) === null) {
                continue;
            }
            const layout = program.classLayout(type);
            if (layout !== null) {
                let map = new Arguments();
                application(program, this.needs, type, map);
                for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
                    const field = program.field(program.at(layout.fields, j));
                    this.image(wanted, map, field.declared, field.type);
                }
            }
        }
        const bodies: borrow<BodyList> = selected.facts.bodies;
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const body: borrow<Body> = bodies.code(program, i).body;
            const open: borrow<TemplateTypes | null> = body.rows.template;
            if (open === null) {
                continue;
            }
            const key = bodies.identity(i);
            const root = is<Id<InstanceKey>>(key) ? key : program.closure(key).owner;
            const declaration = program.rows.sourceOwner(root);
            if (declaration === null) {
                continue;
            }
            const map = applicationArguments(program, this.needs, root, declaration);
            const output = body.result;
            if (output !== null) {
                this.image(wanted, map, open.result, output.type);
            }
            for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                this.image(wanted, map, open.slots.at(j), body.slot(new Id<Slot>(j)).type);
            }
            const tree = body.structure();
            for (let j: uint32 = 0; j < rowCount(open.identities); j += 1) {
                const identity = rowAt(open.identities, j);
                const expression = rowAt(tree.expressions, identity.expression);
                if (is<Literal>(expression.kind)) {
                    const value = program.value(expression.kind.constant);
                    if (is<ScalarConstant>(value)) {
                        const actual = new Id<TypeRow>(value.value.typeKeyPosition());
                        this.image(wanted, map, identity.subject, actual);
                    }
                }
            }
            for (let j: uint32 = 0; j < open.expressions.count(); j += 1) {
                const expression = rowAt(tree.expressions, j);
                this.image(wanted, map, open.expressions.at(j), expression.type);
                // Explicit arguments may occur only in the key. A witness's
                // method arguments are not the interface member's arguments.
                const call = rowAt(open.calls, j);
                if (!is<InstanceKey>(call) || call.made() || !is<Invoke<Child, Target>>(expression.kind)) {
                    continue;
                }
                const target: borrow<Target> = expression.kind.target;
                const actual = is<Id<InstanceKey>>(target)
                    ? program.instance(target).application
                    : is<Id<ExternalKey>>(target)
                      ? program.external(target).application
                      : null;
                if (actual === null) {
                    continue;
                }
                if (call.actuals.count !== actual.actuals.count) {
                    throw new Error("Declared and selected argument counts differ");
                }
                if (call.owner !== null && actual.owner !== null) {
                    this.image(wanted, map, call.owner, actual.owner);
                }
                for (let k: uint32 = 0; k < call.actuals.count; k += 1) {
                    const argument = program.types.argument(call.actuals, k);
                    this.image(wanted, map, argument, program.at(actual.actuals, k));
                }
            }
        }
    }

    direct(id: NeedId): RequirementId | null {
        const stored = this.roots.lookup(id.position, 0);
        return stored === null ? null : new Id<Requirement>(stored);
    }

    private insert(this: mut<Solver>, use: NeedId, own: DeclarationId, request: Request): RequirementId {
        const id = request.id;
        let place = own;
        const names = receiverNames(this.program, own);
        const normalized = this.terms.substitute(this.program, request.subject, names);
        const contract = carries(this.program, this.terms, request.contract, names);
        if (request.onClass) {
            const enclosing = this.program.rows.enclosing.lookup(own.position, 0);
            if (enclosing !== null) {
                const parent = new Id<Declaration>(enclosing);
                if (
                    fits(this.program, this.terms, normalized, parent) &&
                    (contract === null || fits(this.program, this.terms, contract, parent))
                ) {
                    place = parent;
                }
            }
        }
        const answer = this.facts.answer(id);
        const before = this.heads.revision;
        const result = this.heads.include(
            this.program,
            this.facts,
            new Requirement(own, place, id, normalized, contract, answer, request.fieldOnly),
        );
        if (before === this.heads.revision) {
            return result;
        }
        if (this.publishing) {
            throw new Error("Unsettled requirement during supplier publication");
        }
        this.writeType(use, place, contract);
        this.work.changed(place);
        if (
            this.methods.count(place) !== 0 &&
            (!fits(this.program, this.terms, normalized, place) ||
                (contract !== null && !fits(this.program, this.terms, contract, place)))
        ) {
            return result;
        }
        for (let i: uint32 = 0; i < this.methods.count(place); i += 1) {
            const member = this.methods.at(place, i);
            const map = methodArguments(this.program, place, member);
            const subject = this.terms.substitute(this.program, normalized, map);
            const onMember = carries(this.program, this.terms, contract, map);
            const size = this.heads.revision;
            this.heads.include(
                this.program,
                this.facts,
                new Requirement(member, member, id, subject, onMember, answer, request.fieldOnly),
            );
            if (this.heads.revision !== size) {
                this.writeType(use, member, onMember);
                this.work.changed(member);
            }
        }
        return result;
    }

    private read(
        this: mut<Solver>,
        language: Language,
        use: NeedId,
        target: DeclarationId,
        map: Arguments,
        out: mut<List<Request>>,
        operation: Request | null,
    ): void {
        if (!this.publishing) {
            this.work.watch(use, target);
            const own = this.needs.at(use).own;
            const expanding = this.facts.ranges.get(use).expands;
            if (this.tuples.carry(this.program, this.terms, target, own, map, expanding)) {
                this.work.changed(own);
            }
        }
        const head = this.heads.of(target);
        for (let i: uint32 = 0; i < head.count(); i += 1) {
            const row = this.heads.at(head.at(i));
            const id = row.need;
            const subject = this.terms.substitute(this.program, row.subject, map);
            const onClass = language.onClass(this.facts.need(id));
            const contract = carries(this.program, this.terms, row.contract, map);
            const next = new Request(id, subject, contract, onClass, conditional(this.facts, row, operation));
            if (operation !== null) {
                include(out, this.program, this.facts, next);
            } else {
                appendRow(out, next);
            }
        }
    }
    functionBody(source: DeclarationId): InstanceId | null {
        const first = this.source.lookup(source.position, 0);
        return first === null ? null : new Id<InstanceKey>(first);
    }

    private target(term: TypeId, method: DeclarationId | null): InstanceId | null {
        if (method === null) {
            return null;
        }
        if (this.program.types.open(term)) {
            return this.functionBody(method);
        }
        const resolved = this.shapes.lookup(method.position, term.position);
        return resolved === null ? null : new Id<InstanceKey>(resolved);
    }

    private inputs(this: mut<Solver>, language: Language, use: NeedId, destination: mut<List<Request>>): void {
        const current = this.needs.at(use);
        const fact: borrow<Fact> = current.fact;
        const to = callee(this.program, this.needs, current);
        if (to === null) {
            return;
        }
        let map = new Arguments();
        if (is<Call>(fact)) {
            const key = fact.open;
            if (key === null || is<OverloadKey>(key)) {
                throw new Error("No arguments for a declared call");
            }
            const receiver: TypeId | null = is<RequirementKey>(key) ? key.owner : key.owner;
            if (receiver !== null) {
                const base = application(this.program, this.needs, receiver, map);
                if (base !== null && !base.same(to)) {
                    this.read(language, use, base, map, destination, null);
                }
            }
            if (is<RequirementKey>(key)) {
                application(this.program, this.needs, key.contract, map);
            }
            const actuals = is<RequirementKey>(key) ? key.actuals : key.actuals;
            map.apply(this.program, to, actuals);
        } else {
            application(this.program, this.needs, current.subject, map);
        }
        this.read(language, use, to, map, destination, null);
    }

    // A use can be visited during declaration, several times as callees
    // gain requirements, and once at publication. Ask each question once.
    private query(this: mut<Solver>, language: Language, id: NeedId, term: TypeId, grows: boolean): uint32 {
        const next = rowCount(this.answers);
        const found = grows
            ? this.growing.insert(id.position, term.position, next)
            : this.ordinary.insert(id.position, term.position, next);
        if (found !== null) {
            return found;
        }
        const supply = language.supply(id, this.facts.need(id), term, grows);
        if (grows) {
            for (let i: uint32 = 0; i < rowCount(supply.parts); i += 1) {
                if (rowAt(supply.parts, i).at === null) {
                    throw new Error("An expanding supplier requires a proper part");
                }
            }
        }
        appendRow(this.answers, move(supply));
        return next;
    }

    private parts(
        this: mut<Solver>,
        language: Language,
        use: NeedId,
        own: DeclarationId,
        request: Request,
        method: DeclarationId | null,
        answer: uint32,
    ): List<Request> {
        const subject = request.subject;
        const term = this.terms.term(subject);
        let parts = createList<Request>();
        const receiver = owner(this.program, term);
        if (receiver !== null) {
            const map = mapped(this.program, this.needs, this.terms, subject, receiver);
            this.read(language, use, receiver, map, parts, request);
            if (method !== null) {
                this.read(language, use, method, map, parts, request);
            }
        }
        const count = rowCount(rowAt(this.answers, answer).parts);
        for (let i: uint32 = 0; i < count; i += 1) {
            const part = rowAt(rowAt(this.answers, answer).parts, i);
            const at = part.at;
            const child = at === null ? subject : this.terms.part(this.program, subject, at);
            const id = this.facts.part(this.program, language, use, own, part.fact, this.terms.term(child));
            const contract = id.same(request.id) ? request.contract : bound(this.facts.need(id));
            const item = new Request(id, child, contract, part.onClass, request.fieldOnly);
            include(parts, this.program, this.facts, item);
        }
        return move(parts);
    }

    private record(
        this: mut<Solver>,
        use: NeedId,
        term: TypeId,
        id: NeedId,
        contract: Subject | null,
        form: uint32 | null,
        provider: Provider | null,
    ): void {
        let receiver = term;
        let bound = contract;
        if (provider !== null && provider.contract !== null && form !== null) {
            const place = owner(this.program, provider.receiver);
            if (place === null) {
                throw new Error("Missing declaration of a class supplier");
            }
            receiver = provider.receiver;
            bound = provider.contract;
            this.writeType(use, place, receiver);
            this.writeType(use, place, bound);
        }
        if (this.publishing) {
            const target = this.target(receiver, provider === null ? null : provider.method);
            this.supplied.record(new Supplied(receiver, id, bound, form, null, target, null, null));
        }
    }

    // Register each use of an open type in its own binders. Attach it to the
    // first reader so a change to any dependency replays the same equations.
    private writeType(this: mut<Solver>, use: NeedId, place: DeclarationId, subject: Subject | null): void {
        if (subject === null) {
            return;
        }
        const term = this.terms.term(subject);
        if (!this.program.types.open(term) || is<Variable>(this.program.types.at(term).shape)) {
            return;
        }
        const index = rowCount(this.writings);
        const known = is<Id<TypeRow>>(subject)
            ? this.directShapes.insert(place.position, subject.position, index)
            : this.mappedShapes.insert(place.position, subject.position, index);
        if (known !== null) {
            return;
        }
        const previous: uint32 = this.publishing ? 0 : this.first.at(use.position);
        appendRow(this.writings, new Writing(use, place, subject, previous));
        if (!this.publishing) {
            this.first.replace(use.position, index + 1);
            this.work.ask(use);
        }
    }

    private writeArguments(this: mut<Solver>, language: Language, index: uint32): void {
        const entry = rowAt(this.writings, index);
        const use = entry.use;
        const place = entry.place;
        const subject = entry.subject;
        const term = this.terms.term(subject);
        if (this.publishing) {
            appendRow(this.typeValues, createList<Supplier>());
        }
        const shape = this.program.types.at(term).shape;
        const child = singleChild(shape);
        const parts = children(shape);
        if (child !== null) {
            const map = this.terms.mapping(this.program, subject);
            const nested = this.terms.substitute(this.program, child, map);
            this.writeType(use, place, nested);
        }
        if (parts !== null) {
            const map = this.terms.mapping(this.program, subject);
            for (let i: uint32 = 0; i < parts.count; i += 1) {
                const next = this.program.types.argument(parts, i);
                const nested = this.terms.substitute(this.program, next, map);
                this.writeType(use, place, nested);
            }
        }
        const name = owner(this.program, term);
        const alias = name === null ? this.needs.alias(this.program, term) : null;
        const declaration = name ?? (alias === null ? null : alias.declaration);
        if (declaration === null) {
            return;
        }
        const map = mapped(this.program, this.needs, this.terms, subject, declaration);
        let requests = createList<Request>();
        this.read(language, use, declaration, map, requests, null);
        let values = createList<Supplier>();
        for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
            const request = rowAt(requests, i);
            if (sameSubject(subject, request.subject)) {
                const root = this.insert(use, place, request);
                appendRow<Supplier>(values, new FromCaller(root));
            } else {
                const value = this.provide(language, use, place, request);
                appendRow<Supplier>(values, move(value));
            }
        }
        if (this.publishing) {
            replaceRow(this.typeValues, index, move(values));
        }
    }

    private concrete(this: mut<Solver>, term: TypeId, id: NeedId, contract: Subject | null): Supplier {
        const checked = this.supplied.at(term, id, contract);
        if (checked !== null) {
            const excluded = checked.excluded;
            if (excluded !== null) {
                return new Unreachable(id, excluded, term, contract);
            }
            if (
                checked.answer !== null ||
                checked.primitive !== null ||
                checked.cloneBody !== null ||
                checked.test !== null
            ) {
                return new FromTerm(term, contract);
            }
        }
        if (this.publishing) {
            const method = implementation(this.program, term, this.facts.need(id));
            this.record(id, term, id, contract, null, method);
        }
        return new FromTerm(term, contract);
    }

    private provide(
        this: mut<Solver>,
        language: Language,
        use: NeedId,
        own: DeclarationId,
        request: Request,
    ): Supplier {
        const subject = request.subject;
        const term = this.terms.term(subject);
        this.writeType(use, own, request.contract);
        if (!this.program.types.open(term)) {
            const contract = request.contract;
            if (
                contract !== null &&
                is<Choice>(this.facts.need(request.id).fact) &&
                this.program.types.open(this.terms.term(contract))
            ) {
                return new FromCaller(this.insert(use, own, request));
            }
            return this.concrete(term, request.id, contract);
        }
        if (is<Variable>(this.program.types.at(term).shape)) {
            return new FromCaller(this.insert(use, own, request));
        }
        const expanding = this.facts.ranges.get(use).expands;
        let grows = expanding && !is<Id<TypeRow>>(subject);
        for (let i: uint32 = 0; i < rowCount(this.stack); i += 1) {
            const frame = rowAt(this.stack, i);
            if (frame.id.same(request.id) && this.terms.term(frame.subject).same(term)) {
                if (sameSubject(frame.subject, subject) && sameContract(frame.contract, request.contract)) {
                    throw new Error("Circular construction of the same supplier");
                }
                grows = true;
            }
        }
        const answer = this.query(language, request.id, term, grows);
        const form = rowAt(this.answers, answer).form;
        const provider = implementation(this.program, term, this.facts.need(request.id));
        this.record(use, term, request.id, request.contract, form, provider);
        const method = provider === null ? null : provider.method;
        const requests = this.parts(language, use, own, request, method, answer);
        appendRow(this.stack, request);
        this.writeType(use, own, subject);
        let parts = createList<Supplier>();
        for (let i: uint32 = 0; i < rowCount(requests); i += 1) {
            const next = rowAt(requests, i);
            if (sameSubject(subject, next.subject)) {
                const caller = this.insert(use, own, next);
                appendRow<Supplier>(parts, new FromCaller(caller));
            } else {
                const supplier = this.provide(language, use, own, next);
                appendRow<Supplier>(parts, move(supplier));
            }
        }
        popRow(this.stack);
        return new Built(subject, request.contract, form, move(parts));
    }

    // A declaration builds a composed operation under the same rule as a caller.
    // Requiring the outer operation again would make a class supply its own end.
    private constructed(this: mut<Solver>, language: Language, id: NeedId): boolean {
        const subject = this.needs.at(id).subject;
        if (is<Variable>(this.program.types.at(subject).shape)) {
            return false;
        }
        const answer = this.query(language, id, subject, false);
        const supply = rowAt(this.answers, answer);
        for (let i: uint32 = 0; i < rowCount(supply.parts); i += 1) {
            if (rowAt(supply.parts, i).at === null) {
                return false;
            }
        }
        return true;
    }

    // A declared shape reads the requirements of its declaration through inputs.
    // An intrinsic one has no such head. Its native constructor can require bounds.
    private outerShape(this: mut<Solver>, language: Language, use: NeedId): boolean {
        if (is<Parameter>(this.facts.answer(use))) {
            return true;
        }
        const need = this.needs.at(use);
        if (callee(this.program, this.needs, need) !== null) {
            return false;
        }
        const subject = need.subject;
        const answer = this.query(language, use, subject, false);
        return rowCount(rowAt(this.answers, answer).parts) !== 0;
    }

    private evaluate(this: mut<Solver>, language: Language, use: NeedId): List<Supplier> {
        let values = createList<Supplier>();
        const shape = is<Shape>(this.needs.at(use).fact);
        const outer = !shape || this.outerShape(language, use);
        const current = this.needs.at(use);
        const own = current.own;
        if (outer && !is<Call>(current.fact) && this.direct(use) === null) {
            const request = new Request(
                use,
                current.subject,
                bound(current),
                language.onClass(current),
                fieldOperation(current),
            );
            const supplier = this.provide(language, use, own, request);
            appendRow<Supplier>(values, move(supplier));
        } else {
            let inputs = createList<Request>();
            this.inputs(language, use, inputs);
            for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
                const supplier = this.provide(language, use, own, rowAt(inputs, i));
                appendRow<Supplier>(values, move(supplier));
            }
        }
        return move(values);
    }

    solve(this: mut<Solver>, language: Language): void {
        const count = this.needs.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<Need>(i);
            const row = this.needs.at(id);
            const fact: borrow<Fact> = row.fact;
            const shape = is<Shape>(fact);
            const call = is<Call>(fact);
            const direct = is<Call>(fact) && is<InstanceKey>(fact.open);
            const extra = is<Parameter>(this.facts.answer(id));
            const build = shape || (!call && this.constructed(language, id));
            if (!build && (!direct || extra)) {
                const directNeed = this.needs.at(id);
                const request = new Request(
                    id,
                    directNeed.subject,
                    bound(directNeed),
                    language.onClass(directNeed),
                    fieldOperation(directNeed),
                );
                const declaration = directNeed.own;
                const head = this.insert(id, declaration, request);
                this.roots.insert(i, 0, head.position);
            }
            if (build || call) {
                this.work.ask(id);
            }
        }
        while (true) {
            const use = this.work.take();
            if (use === null) {
                break;
            }
            this.evaluate(language, use);
            let cursor = this.first.at(use.position);
            while (cursor !== 0) {
                const index = cursor - 1;
                cursor = rowAt(this.writings, index).previous;
                this.writeArguments(language, index);
            }
        }
        this.publishing = true;
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<Need>(i);
            const need = this.needs.at(id);
            if (is<Shape>(need.fact)) {
                this.named.insert(need.own.position, need.subject.position, i);
            }
            const values = this.evaluate(language, id);
            appendRow(this.values, move(values));
        }
    }

    private closeHead(this: mut<Solver>, declaration: DeclarationId, map: Arguments, language: Language): uint32 {
        const rows = this.heads.of(declaration);
        if (rows.count() === 0) {
            return 0;
        }
        let parts = createList<Supplier>();
        for (let j: uint32 = 0; j < rows.count(); j += 1) {
            const row = this.heads.at(rows.at(j));
            const id = row.need;
            const term = this.terms.substitute(this.program, row.subject, map);
            const contract = carries(this.program, this.terms, row.contract, map);
            if (is<Id<TypeRow>>(term) && !this.program.types.open(term)) {
                const supplier = this.concrete(term, id, contract);
                appendRow<Supplier>(parts, move(supplier));
            } else {
                const request = new Request(id, term, contract, false, row.fieldOnly);
                const supplier = this.provide(language, id, declaration, request);
                appendRow<Supplier>(parts, move(supplier));
            }
        }
        appendRow(this.values, move(parts));
        return rowCount(this.values);
    }

    private closeType(this: mut<Solver>, subject: TypeId, language: Language): void {
        if (this.program.types.open(subject) || this.closed.lookup(subject.position, 0) !== null) {
            return;
        }
        let map = new Arguments();
        const declaration = application(this.program, this.needs, subject, map);
        if (declaration !== null) {
            const index = this.closeHead(declaration, map, language);
            this.closed.insert(subject.position, 0, index);
        }
    }

    closeApplications(this: mut<Solver>, selected: Selection, language: Language): void {
        const demands: borrow<List<Demand>> = selected.facts.demand;
        for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
            const subject = rowAt(demands, i).subject;
            if (is<Id<TypeRow>>(subject)) {
                this.closeType(subject, language);
            }
        }
        for (let i: uint32 = 0; i < this.program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (is<InterfaceType>(this.program.types.at(type).shape) || this.needs.sources.at(i) !== 0) {
                this.closeType(type, language);
            }
        }
        for (let i: uint32 = 0; i < this.program.instances(); i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const root = new Id<InstanceKey>(i);
            const declaration = this.program.rows.sourceOwner(root);
            let index: uint32 = 0;
            if (declaration !== null && this.heads.of(declaration).count() !== 0) {
                const map = applicationArguments(this.program, this.needs, root, declaration);
                index = this.closeHead(declaration, map, language);
            }
            this.instances.insert(i, 0, index);
        }
        for (let i: uint32 = 0; i < rowCount(this.writings); i += 1) {
            this.writeArguments(language, i);
        }
    }

    instance(id: InstanceId): borrow<List<Supplier>, this> {
        const index = this.instances.lookup(id.position, 0);
        if (index === null) {
            throw new Error("No suppliers for an unselected application");
        }
        return index === 0 ? this.empty : rowAt(this.values, index - 1);
    }

    type(own: DeclarationId | null, term: Subject): borrow<List<Supplier>, this> {
        if (!is<Id<TypeRow>>(term)) {
            const at = own === null ? null : this.mappedShapes.lookup(own.position, term.position);
            if (at === null) {
                throw new Error("Missing remapped type in this definition");
            }
            return rowAt(this.typeValues, at);
        }
        if (!this.program.types.open(term)) {
            const index = this.closed.lookup(term.position, 0);
            return index === null || index === 0 ? this.empty : rowAt(this.values, index - 1);
        }
        if (own === null) {
            throw new Error("Open type without its enclosing declaration");
        }
        const mapped = this.directShapes.lookup(own.position, term.position);
        if (mapped !== null) {
            return rowAt(this.typeValues, mapped);
        }
        const index = this.named.lookup(own.position, term.position);
        if (index === null) {
            throw new Error("No written type in this declaration");
        }
        const rows = rowAt(this.values, index);
        if (rowCount(rows) === 1 && is<Parameter>(this.facts.answer(new Id<Need>(index)))) {
            const first = rowAt(rows, 0);
            if (is<Built>(first)) {
                return first.parts;
            }
        }
        return rows;
    }
}
function contains(need: Need, site: Site): boolean {
    for (let i: uint32 = 0; i < rowCount(need.sites); i += 1) {
        if (rowAt(need.sites, i).same(site)) {
            return true;
        }
    }
    return false;
}

function rank(check: SiteCheck): uint32 {
    const policy = check.policy;
    return is<AlwaysCheck>(policy) ? 2 : is<TestOnly>(policy) ? 1 : 0;
}

function join(first: SiteCheck | null, next: SiteCheck | null): SiteCheck | null {
    if (first === null || next === null) {
        return first ?? next;
    }
    const left = first.fault;
    const right = next.fault;
    if (left !== null && right !== null && (left.label !== right.label || left.text !== right.text)) {
        throw new Error("Different failure continuations at a joined check");
    }
    const policy = rank(next) > rank(first) || first.policy === null ? next.policy : first.policy;
    return new SiteCheck(policy, left ?? right, first.fails || next.fails);
}

function selectedTarget(groups: Groups, target: InstanceId | ExternalId | null): InstanceId | ExternalId | null {
    if (target === null) {
        return null;
    }
    if (is<Id<ExternalKey>>(target)) {
        return groups.external(target) ?? target;
    }
    return groups.instance(target);
}

// Add executable answers only from selected uses. In particular an open
// implementation is not the closed routine at the same numeric position.
function closedUses(program: Program, selected: Selection, solver: mut<Solver>, groups: Groups, uses: Uses): void {
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const root = new Id<InstanceKey>(i);
        const declaration = program.rows.sourceOwner(root);
        if (declaration === null) {
            continue;
        }
        const bindings = applicationArguments(program, solver.needs, root, declaration);
        const rows = solver.needs.of(declaration);
        for (let j: uint32 = 0; j < rows.count(); j += 1) {
            const id = rows.at(j);
            const row = solver.needs.at(id);
            const fact: borrow<Fact> = row.fact;
            const shape = program.types.at(row.subject).shape;
            // Tests ask about the declared view, which can be an entire application or union.
            const clone = is<Copy>(fact) && fact.explicit;
            if (is<Variable>(shape) ? shape.asked : !is<Choice>(fact) && !clone) {
                continue;
            }
            const term = solver.terms.substitute(program, row.subject, bindings);
            if (!is<Id<TypeRow>>(term) || program.types.open(term)) {
                continue;
            }
            const contract = carries(program, solver.terms, bound(row), bindings);
            if (is<Call>(fact) && !is<RequirementKey | OverloadKey>(fact.open)) {
                continue;
            }
            for (let k: uint32 = 0; k < rowCount(row.sites); k += 1) {
                const site = rowAt(row.sites, k);
                const path = uses.path(root, site.path);
                let test: TestAnswer | null = null;
                let excluded: Site | null = null;
                let answer: InstanceId | ExternalId | null = null;
                let primitive: PrimitiveWitness | null = null;
                let structural: InstanceId | null = null;
                if (path === null) {
                    const proof: borrow<TemplateTypes | null> = program.instance(root).code.body.rows.template;
                    if (proof === null || rowCount(proof.choices) === 0) {
                        throw new Error("Missing arrow without a checked exclusion");
                    }
                    excluded = site;
                } else if (is<Point>(site.at)) {
                    if (is<Choice>(fact)) {
                        test = uses.whole(path, site);
                        if (test === null) {
                            excluded = site;
                        }
                    } else if (uses.excluded(path, site)) {
                        excluded = site;
                    } else if (clone) {
                        const target = uses.target(path, site);
                        if (is<Id<InstanceKey>>(target)) {
                            if (program.instance(target).origin.role.same(roleTransfer)) {
                                structural = target;
                            } else {
                                answer = target;
                            }
                        } else if (target !== null) {
                            throw new Error("A checked clone has an unrelated target");
                        }
                    } else if (is<Call>(fact)) {
                        const target = uses.target(path, site);
                        if (target === null || is<Id<InstanceKey> | Id<ExternalKey>>(target)) {
                            answer = selectedTarget(groups, target);
                        } else {
                            primitive = target;
                        }
                    }
                }
                let supply = new Supplied(term, id, contract, null, excluded, answer, primitive, move(test));
                supply.cloneBody = structural;
                solver.supplied.record(move(supply));
            }
        }
    }
}

export class Requirements {
    readonly evaluations: Evaluations;
    private readonly program: borrow<Program, program>;
    private readonly solved: origins<Solver, program | needs>;
    private readonly representatives: origins<Groups, needs>;
    private readonly raised: PairIndex;
    private readonly uses: origins<Uses, program | selected | needs>;

    constructor(
        program: Program,
        selected: Selection,
        needs: Needs,
        links: owned<ExternalForms | null>,
        language: Language,
    ) {
        const groups = new Groups(program, selected, needs, move(links));
        const uses = new Uses(program, selected, needs);
        this.evaluations = new Evaluations(program, selected, needs, uses);
        let result = new Solver(program, selected, needs, language, groups);
        result.indexImages(program, selected);
        closedUses(program, selected, result, groups, uses);
        result.tuples.seed(this.evaluations, needs);
        result.solve(language);
        result.closeApplications(selected, language);
        result.terms.prepare(program);
        this.program = program;
        this.solved = move(result);
        this.representatives = move(groups);
        this.raised = familyLoans(program, selected, needs.written);
        this.uses = move(uses);
    }

    functionBody(source: DeclarationId): InstanceId | null {
        return this.solved.functionBody(source);
    }

    count(): uint32 {
        return this.solved.heads.count();
    }

    evaluationCount(own: DeclarationId): uint32 {
        return this.solved.tuples.count(own);
    }

    evaluationAt(own: DeclarationId, index: uint32): borrow<EvaluationUse, this> {
        return this.solved.tuples.at(own, index);
    }

    declared(): borrow<Needs, this> {
        return this.solved.needs;
    }

    need(id: NeedId): borrow<Need, this> {
        return this.solved.facts.need(id);
    }

    at(id: RequirementId): borrow<Requirement, this> {
        return this.solved.heads.at(id);
    }

    loans(): borrow<PairIndex, this> {
        return this.raised;
    }

    groups(): borrow<Groups, this> {
        return this.representatives;
    }

    terms(): borrow<Terms, this> {
        return this.solved.terms;
    }

    private requireUse(written: BodyId, need: NeedId, site: Site): void {
        const item = this.declared().at(need);
        if (!contains(item, site)) {
            throw new Error("Need does not occur at this site");
        }
        const root = is<Id<InstanceKey>>(written) ? written : this.program.closure(written).owner;
        const source = this.program.rows.sourceOwner(root);
        if (source === null || !source.same(item.own) || is<FieldSite>(site.at)) {
            throw new Error("Site is outside its declaration");
        }
        if (is<Id<InstanceKey>>(written)) {
            if (site.path !== 0) {
                throw new Error("Arrow use at a function root");
            }
        } else {
            const arrow: borrow<TemplateTypes | null> = this.program.closure(written).code.body.rows.template;
            if (arrow === null || arrow.path !== site.path) {
                throw new Error("Use belongs to another arrow");
            }
        }
    }

    test(application: BodyId, need: NeedId, site: Site): TestAnswer | Unreachable {
        this.requireUse(application, need, site);
        if (!is<Choice>(this.need(need).fact)) {
            throw new Error("The need is not a type test");
        }
        const answer = this.uses.test(application, site);
        if (answer === null) {
            return new Unreachable(need, site, this.need(need).subject, null);
        }
        if (is<IdList<TypeRow>>(answer)) {
            return new TestAnswer(null, move(answer));
        }
        return new TestAnswer(answer, new IdList<TypeRow>());
    }

    direct(need: NeedId): RequirementId | null {
        return this.solved.direct(need);
    }

    exclusion(supplier: Unreachable): boolean {
        const subject = supplier.subject;
        if (!is<Id<TypeRow>>(subject)) {
            return false;
        }
        const row = this.solved.supplied.at(subject, supplier.need, supplier.contract);
        if (row === null) {
            return false;
        }
        const site = row.excluded;
        return site !== null && site.same(supplier.site) && contains(this.need(row.need), site);
    }

    supplied(): borrow<List<Supplied>, this> {
        return this.solved.supplied.rows;
    }

    answers(need: NeedId): borrow<List<DeclaredAnswer>, this> {
        return this.range(need).answers;
    }

    providers(contract: DeclarationId, position: uint32): List<Provider> {
        return this.solved.facts.ranges.providers(this.program, contract, position);
    }
    range(need: NeedId): borrow<Range, this> {
        return this.solved.facts.ranges.get(need);
    }

    answer(need: NeedId): Answer {
        const direct = this.direct(need);
        return direct === null ? this.solved.facts.answer(need) : this.at(direct).answer;
    }

    of(own: DeclarationId): IdList<Requirement> {
        return this.solved.heads.of(own);
    }

    instance(id: InstanceId): borrow<List<Supplier>, this> {
        return this.solved.instance(id);
    }

    type(own: DeclarationId | null, term: Subject): borrow<List<Supplier>, this> {
        return this.solved.type(own, term);
    }

    supply(written: BodyId, need: NeedId, site: Site): borrow<List<Supplier>, this> {
        this.requireUse(written, need, site);
        return rowAt(this.solved.values, need.position);
    }

    events(): borrow<Uses, this> {
        return this.uses;
    }

    check(written: BodyId, need: NeedId, site: Site, application: InstanceId | null): SiteCheck | null {
        this.requireUse(written, need, site);
        if (application !== null) {
            const body = this.uses.path(application, site.path);
            if (body === null) {
                return null;
            }
            this.requireUse(body, need, site);
            return this.uses.check(body, site);
        }
        const members = this.representatives.members(written);
        let answer: SiteCheck | null = null;
        for (let i: uint32 = 0; i < rowCount(members); i += 1) {
            answer = join(answer, this.uses.check(rowAt(members, i), site));
        }
        return answer;
    }
}
