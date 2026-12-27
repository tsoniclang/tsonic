import { compileClient } from "@tsonic/host/build";
import { target as backend } from "../../scripts/target.mjs";

let client, loading;

// Compiles the client once for a test process, with the one that evaluates its programs.
// A call that comes while this runs waits for it.
export async function load() {
    loading ??= compileClient("test/program/client.ts", { roots: ["test/program/build.ts", "test/program/body.ts", "test/evaluate/session.ts"], contracts: backend.contracts });
    return client = await loading;
}

const mode = { read: 0, change: 1, value: 2 };

// One function while it is written. A place is [slot, ...steps], a step is made by `field`, `element`, `arm` or `target`.
class Code {
    constructor(program) { this.program = program; this.draft = client.createDraft(); this.types = []; this.steps = new Map(); this.known = new Map(); this.lists = new Map(); this.marks = [0]; }

    slot(kind, type, content) {
        const position = client[kind](this.draft, type, mode[content]);
        this.types[position] = type;
        return position;
    }
    input(type, content = "value") { return this.slot("input", type, content); }
    captured(type, content = "value") { return this.slot("captureSlot", type, content); }
    local(type, content = "value") { return this.slot("local", type, content); }
    temporary(type, content = "value") { return this.slot("temporary", type, content); }
    // A return without a slot of its own names this one.
    output(type, content = "value") { return this.out = this.slot("output", type, content); }

    // A module constant as the root of a place.
    constantPlace(constant, type, ...steps) { return [{ constant, type }, ...steps]; }
    place([root, ...steps]) {
        let type = root.type ?? this.types[root];
        for (const [kind, first, next, step] of steps) {
            type = next ?? first;
            if (kind === "field") client.fieldStep(this.draft, first, next);
            else if (kind === "element") client.elementStep(this.draft, first, next);
            else if (kind === "constant") client.constantStep(this.draft, first, next);
            else if (kind === "arm") client.armStep(this.draft, first);
            else if (kind === "shared") {
                for (const [member, position] of next) client.memberField(this.draft, member, position);
                client.sharedStep(this.draft, first, type = step);
            }
            else client.targetStep(this.draft, first);
        }
        return root.type === undefined ? client.place(this.draft, root, type) : client.constantPlace(this.draft, root.constant, type);
    }

    unpack(value, parts) { for (const slot of parts) client.part(this.draft, slot); client.unpacks(this.draft, value); return parts; }
    // `named` has pairs of a position and a slot.
    unpackList(value, { width, named, count = -1, skipped = -1, tail = -1 }) {
        for (const [position, slot] of named) client.namedPart(this.draft, position, slot);
        client.width(this.draft, width);
        client.unpacksList(this.draft, value, count + 1, skipped + 1, tail + 1);
    }

    move(result, place) { client.moves(this.draft, result, this.place(place)); return result; }
    copy(result, place) { client.copies(this.draft, result, this.place(place)); return result; }
    lend(result, place, content = "change") { client.lends(this.draft, result, this.place(place), mode[content]); return result; }
    write(place, from) { client.writes(this.draft, this.place(place), from); }
    // Holds the place while `inside` is written.
    held(place, inside) {
        const pin = this.temporary(place.length === 1 ? this.types[place[0]] : place.at(-1).at(-1), "read");
        client.pins(this.draft, pin, this.place(place));
        const result = inside();
        client.unpins(this.draft, pin);
        return result;
    }
    begin(result) { client.begins(this.draft, result, this.types[result]); return result; }
    complete(object) { client.completes(this.draft, object); }
    identity(result, left, right) { this.compare(result, "equal", left, right, "identity"); }
    // A new loan for change of a place, in a temporary.
    loan(place, type) { return this.lend(this.temporary(type, "change"), place); }

    // An operand is a place, an int32 as a constant, or { constant }.
    reads(...operands) {
        for (const operand of operands) {
            if (typeof operand === "number") client.readsConstant(this.draft, this.program.number(operand));
            else if (operand.constant !== undefined) client.readsConstant(this.draft, operand.constant);
            else client.readsPlace(this.draft, this.place(operand));
        }
    }
    // `mode` is checked, wrapping, or sure for a checked operation that cannot fail.
    compute(result, name, left, right, { type = "int32", mode = "checked" } = {}) {
        this.reads(left, right);
        client.computes(this.draft, result, name, type, mode);
        return result;
    }
    computeOne(result, name, operand, type = "int32", mode = "checked") {
        this.reads(operand);
        client.computesOne(this.draft, result, name, type, mode);
        return result;
    }
    convert(result, from, to, operand, mode = "wrapping") { this.reads(operand); client.converts(this.draft, result, from, to, mode); return result; }
    bound(index, length) { this.reads(index, length); client.bounds(this.draft); }
    // `subject` is a numeric type, or truth, text, index or identity.
    compare(result, name, left, right, subject = "int32") { this.reads(left, right); client.compares(this.draft, result, name, subject); return result; }
    negate(result, operand) { this.reads(operand); client.negates(this.draft, result); return result; }
    testArm(result, place, type) { client.testsArm(this.draft, result, this.place(place), type); return result; }

    inside(write) { client.opens(this.draft); write(); client.ends(this.draft); }
    // The operand of the test is read after the blocks are written, because the client gathers it last.
    choose(test, yes, no = () => {}) { this.inside(yes); this.inside(no); this.reads(test); client.chooses(this.draft); }
    loop(body, step = () => {}) {
        const mark = client.loop(this.draft);
        this.inside(() => body(mark));
        this.inside(() => step(mark));
        client.repeats(this.draft, mark);
    }
    leave(result, from) { this.write([result], from); return this.end(result); }
    end(result = this.out ?? -1) { client.returns(this.draft, result + 1); return this.last(); }
    break(mark) { client.breaks(this.draft, mark); return this.last(); }
    continue(mark) { client.continues(this.draft, mark); return this.last(); }

    // The number of the operation that was written last.
    last() { return client.lastOperation(this.draft); }
    scope(body) {
        const mark = client.scope(this.draft);
        this.marks.push(mark);
        this.enclosed(mark, body);
        return mark;
    }
    enclosed(mark, body) {
        this.inside(() => body(mark));
        client.scoped(this.draft, mark);
    }
    error() { return client.errorSlot(this.draft, this.program.failure()); }
    // Each part is one scope. With a finalizer the operation is alone in a scope that has the waiting error.
    // `facts` counts only the scopes that a test writes itself.
    protect(body, handler, finalizer) {
        const part = write => write && (() => this.enclosed(client.scope(this.draft), write));
        const guard = pending => this.guard(part(body), handler && (() => {
            let error;
            this.enclosed(client.scope(this.draft), () => { error = this.error(); handler(error); });
            return error;
        }), part(finalizer), pending);
        if (!finalizer) return guard(-1);
        let last;
        this.enclosed(client.scope(this.draft), () => { last = guard(this.error()); });
        return last;
    }
    // The parts write their scopes. `handler` returns the slot of its error.
    guard(body, handler, finalizer, pending) {
        let error = -1;
        this.inside(body);
        if (handler) this.inside(() => { error = handler(); });
        if (finalizer) this.inside(finalizer);
        client.protects(this.draft, error + 1, pending + 1);
        return this.last();
    }
    // A body that can wait is a task or a sequence.
    suspends(form) { client.suspends(this.draft, ["ordinary", "task", "sequence"].indexOf(form)); return this; }
    start() { client.starts(this.draft); return this.last(); }
    await(task, result = -1) { client.awaits(this.draft, result + 1, task); return this.last(); }
    yield(value) { client.yields(this.draft, value); return this.last(); }
    raise(error) { client.raises(this.draft, error); return this.last(); }

    // What verify finds out. A release is { place, type, flag } or { flag, first, second }; an edge is [operation, way].
    // Equal releases and equal lists have the same number.
    release(step) {
        const list = step.first ? [step.first, step.second].map(steps => this.list(steps)) : [this.places(step.place), step.type, (step.flag ?? -1) + 1];
        const key = (step.first ? "either " + step.flag + " " : "") + list;
        if (!this.steps.has(key)) this.steps.set(key, step.first ? client.either(this.draft, step.flag, ...list) : client.release(this.draft, ...list));
        return this.steps.get(key);
    }
    places(place) {
        const key = JSON.stringify(place);
        if (!this.known.has(key)) this.known.set(key, this.place(place));
        return this.known.get(key);
    }
    list(steps) {
        return steps.map(step => this.release(step)).reduceRight((rest, step) => {
            const key = step + " " + rest;
            if (!this.lists.has(key)) this.lists.set(key, client.list(this.draft, step, rest));
            return this.lists.get(key);
        }, 0);
    }
    // `root` is a list of [operation, way, steps] for the root scope, `exits` has such a list for each other scope.
    // A flag is { scope, start, set, clear } with lists of [operation, way, unless]. Without a scope it belongs to the root.
    facts({ root = [], exits = [], flags = [], previous = new Map() }) {
        const lists = new Map([root, ...exits].map((list, position) => [this.marks[position], list]));
        for (let mark = 0; mark <= Math.max(...lists.keys()); mark += 1) {
            for (const [operation, way, steps] of lists.get(mark) ?? []) client.exit(this.draft, mark, operation, way, this.list(steps));
            client.exits(this.draft);
        }
        for (const { scope = 0, start = false, set, clear } of flags) {
            const change = ([operation, way, unless = -1]) => client.change(this.draft, operation, way, unless + 1);
            set.forEach(change);
            client.flagSet(this.draft);
            clear.forEach(change);
            client.flagClear(this.draft, scope, start);
        }
        const last = this.last();
        for (let position = 0; position <= last; position += 1) {
            client.operationFacts(this.draft, this.list(previous.get(position) ?? []));
        }
    }

    take(inputs) { for (const input of inputs) typeof input === "object" ? client.takeConstant(this.draft, input.constant) : client.take(this.draft, input); }
    // A constant as an input is written { constant }.
    callExternal(target, inputs, result = -1) { this.take(inputs); client.callsExternal(this.draft, result + 1, target); return result; }
    callConstant(callee, inputs, result = -1) { this.take(inputs); client.callsConstant(this.draft, result + 1, callee); return result; }
    builtIn(name, type, inputs, result = -1) { this.take(inputs); client.callsBuiltIn(this.draft, result + 1, name, type); return result; }
    items(result, elements) { this.take(elements); client.buildsArray(this.draft, result, this.types[result]); return result; }
    fill(result) { client.fillsArray(this.draft, result, this.types[result]); return result; }
    widen(result, from, value) { this.take([value]); client.widens(this.draft, result, from, this.types[result]); return result; }
    writeConstant(place, constant) { client.writesConstant(this.draft, this.place(place), constant); }
    // The value of a constant of the module.
    constant(result, constant) { client.copies(this.draft, result, client.constantPlace(this.draft, constant, this.types[result])); return result; }
    call(target, inputs, result = -1) { this.take(inputs); client.callsInstance(this.draft, result + 1, target); return result; }
    callValue(callee, inputs, result = -1) { this.take(inputs); client.callsValue(this.draft, result + 1, callee); return result; }
    callMember(member, inputs, result = -1) { this.take(inputs); client.callsMember(this.draft, result + 1, member); return result; }
    // `captures` is a list of [value, place].
    close(result, body, captures) {
        for (const [from, place] of captures) client.capture(this.draft, from, this.place(place));
        client.closes(this.draft, result, body);
        return result;
    }
    show(result, delivery, from, content) { client.shows(this.draft, result, delivery, from, mode[content]); return result; }
    // Borrow an interface variable whose object holds the loan in its first field.
    through(seen, holder, delivery, loan) {
        const made = this.begin(this.temporary(holder));
        this.write([made, field(0, this.types[loan])], loan);
        this.complete(made);
        const shown = this.show(this.local(seen), delivery, made, "value");
        return this.loan([shown], seen);
    }

    done(name, result = -1, type = this.program.nothing, content = "value") {
        return client.instance(this.program.builder, this.draft, name, result + 1, client.functionResult(result < 0 ? type : this.types[result], mode[content]));
    }
    doneClosure(result = -1, content = "value") {
        return client.closure(this.program.builder, this.draft, result + 1, result < 0 ? this.program.nothing : this.types[result], mode[content]);
    }
}

const numbers = ["int8", "int16", "int32", "int64", "uint8", "uint16", "uint32", "uint64", "float16", "bfloat16", "float32", "float64"];
const view = new DataView(new ArrayBuffer(8));
// The bits of a number, the high word first.
function bits(type, value) {
    if (type === "float64") { view.setFloat64(0, value); return [view.getUint32(0), view.getUint32(4)]; }
    if (type === "float16") { view.setFloat16(0, value); return [0, view.getUint16(0)]; }
    if (type === "bfloat16") {
        view.setFloat32(0, value);
        if (!Number.isNaN(value) && (view.getUint16(2) !== 0 || view.getFloat32(0) !== value)) throw new Error("Inexact bfloat16 fixture");
        return [0, view.getUint16(0)];
    }
    if (type === "float32") { view.setFloat32(0, value); return [0, view.getUint32(0)]; }
    const width = BigInt(type.match(/\d+/)[0]), whole = BigInt.asUintN(Number(width), BigInt(value));
    return [Number(whole >> 32n), Number(whole & 0xffffffffn)];
}
export function fromBits(type, high, low) {
    view.setUint32(0, high); view.setUint32(4, low);
    if (type === "float64") return view.getFloat64(0);
    if (type === "float16") return view.getFloat16(6);
    if (type === "bfloat16") { view.setUint32(0, low << 16); return view.getFloat32(0); }
    if (type === "float32") return view.getFloat32(4);
    const whole = BigInt(high) << 32n | BigInt(low), width = Number(type.match(/\d+/)[0]);
    const value = type.startsWith("u") ? whole : BigInt.asIntN(width, whole);
    return width === 64 ? value : Number(value);
}

export class Program {
    constructor() {
        this.builder = client.createBuilder();
        for (const name of ["truth", "text", "absence", "nothing"]) this[name] = client[name](this.builder);
        for (const name of numbers) this[name] = client.numeric(this.builder, name);
    }
    union(...arms) { for (const arm of [...arms].sort((a, b) => a - b)) client.typeItem(this.builder, arm); return client.union(this.builder); }
    array(element, length) { return client.array(this.builder, element, length); }
    list(element) { return client.growing(this.builder, element); }
    slice(element) { return client.slice(this.builder, element); }
    map(key, element) { return client.mapping(this.builder, key, element); }
    shared(payload) { return client.shared(this.builder, payload); }
    sequence(payload) { return client.sequence(this.builder, payload); }
    task(payload) { return client.task(this.builder, payload); }
    weak(payload) { return client.weak(this.builder, payload); }
    atomic(payload) { return client.atomic(this.builder, payload); }
    mutex(payload) { return client.mutex(this.builder, payload); }
    guard(payload) { return client.guard(this.builder, payload); }
    failure() { return client.failure(this.builder); }
    view() { return client.view(this.builder); }
    unimplemented(seen, inputs, result, content = "value") {
        client.unimplemented(this.builder, seen, inputs.draft, client.functionResult(result, mode[content]));
    }
    // An input is a type, or [type, content].
    callable(inputs, result = this.nothing, content = "value") {
        for (const input of inputs) { const [type, content] = [input, "value"].flat(); client.parameter(this.builder, type, mode[content]); }
        return client.callable(this.builder, result, mode[content]);
    }
    // A field is a type or [type, content]. All are readonly or none.
    record(name, fields, frozen = false) {
        for (const [field, input] of Object.entries(fields)) {
            const [type, content] = [input, "value"].flat();
            client.field(this.builder, field, type, mode[content], frozen);
        }
        return client.record(this.builder, name);
    }
    // A record type. Its fields stand in the order of their names.
    shape(fields) {
        for (const name of Object.keys(fields).sort()) client.field(this.builder, name, fields[name], mode.value, false);
        return client.shape(this.builder);
    }
    // Says that a class or a record has no copy.
    uncopied(type) { client.uncopied(this.builder, type); return type; }
    // A class with `@reference`.
    reference(name, fields) {
        client.byReference(this.builder, true);
        const type = this.record(name, fields);
        client.byReference(this.builder, false);
        return type;
    }
    // A part is [position of the field, type], or [kind, type] with the kind arm, elements or payload.
    cleanup(type, parts = [], hook = -1) {
        for (const [place, part] of parts) typeof place === "number" ? client.fieldPart(this.builder, place, part) : client[place + "Part"](this.builder, part);
        client.cleanup(this.builder, type, hook + 1);
    }
    delivery(concrete, seen, members) { for (const member of members) client.member(this.builder, member); return client.delivery(this.builder, concrete, seen); }
    entry(name, instance) { client.entry(this.builder, name, instance); }
    code() { return new Code(this); }
    // The output modules as a list of { path, text }.
    files() {
        const files = client.print(this.builder), refused = client.refused(files);
        if (refused !== null) throw new Error(refused + (files.internal ? ": " + files.internal.cause.message : ""));
        this.runtime = Array.from({ length: client.runtimeCount(files) }, (_, at) => client.runtimeName(files, at));
        return Array.from({ length: client.fileCount(files) }, (_, at) => ({ path: client.filePath(files, at), text: client.fileText(files, at) }));
    }
    // How many operations of the function build an object as one literal.
    literals(instance) { return client.literals(client.program(this.builder), instance); }
    print() { return this.files()[0].text; }
    module(name) { client.module(this.builder, name); }
    // Constants. The parts are constants.
    number(value, type = "int32") { return client.numberValue(this.builder, type, ...bits(type, value)); }
    truthValue(value) { return client.truthValue(this.builder, value); }
    textValue(value) { return client.textValue(this.builder, value); }
    absent() { return client.absentValue(this.builder); }
    functionValue(type, target) { return client.functionValue(this.builder, type, target); }
    externalValue(type, target) { return client.externalValue(this.builder, type, target); }
    // `changes` has the constant for each position that is not zero.
    filled(type, changes) {
        for (const [position, value] of Object.entries(changes)) client.changed(this.builder, Number(position), value);
        return client.filled(this.builder, type);
    }
    aggregate(type, parts) { for (const part of parts) client.component(this.builder, part); return client.aggregate(this.builder, type); }
    constant(name, type, value) { return client.moduleConstant(this.builder, name, type, value); }
    external(name, specifier, inputs, result = this.nothing, content = "value") {
        const draft = client.createDraft();
        for (const input of inputs) { const [type, content] = [input, "value"].flat(); client.input(draft, type, mode[content]); }
        return client.external(this.builder, draft, name, specifier, client.functionResult(result, mode[content]));
    }
    forWorker() { client.forWorker(this.builder); }
    layout(worker = false) {
        const layout = client.layout(client.program(this.builder), worker);
        const ask = name => (...inputs) => client[name](layout, ...inputs);
        return Object.fromEntries(["tagged", "tag", "fixed", "releases", "throws", "addressed", "key", "boxed", "way"].map(name => [name, ask(name)]));
    }
}

export const field = (position, type) => ["field", position, type];
export const element = (index, type) => ["element", index, type];
// An element whose index is a constant.
export const fixed = (constant, type) => ["constant", constant, type];
export const arm = type => ["arm", type];
// The field with this name in the member that is active. `members` has pairs of a type and a position.
export const shared = (name, type, members) => ["shared", name, members, type];
export const target = type => ["target", type];
