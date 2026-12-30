import { compileClient } from "../../bootstrap/client.mjs";

let client, compiled;

const parts = [
    "builder",
    "types",
    "bodies",
    "operations",
    "releases",
    "functions",
    "constants",
    "parts",
    "instances",
    "references",
];

// Compiles the client once for a test process, also if several files ask for it at the same time.
export async function load() {
    compiled ??= compileClient("test/evaluate/client/session.tsonic.ts", {
        roots: parts.map(name => "test/evaluate/client/" + name + ".tsonic.ts"),
    });
    client = await compiled;
    return client;
}

const mode = { read: 0, change: 1, value: 2 };

// One function while it is written. A place is [slot, ...steps], a step is made by `field`, `element`, `arm` or `target`.
class Code {
    constructor(program) {
        this.program = program;
        this.first = program.origins;
        program.origins += 1000;
        this.draft = client.createDraft(program.builder, this.first);
        this.types = [];
        this.known = new Map();
    }

    slot(kind, type, content) {
        const position = client[kind](this.draft, type, mode[content]);
        this.types[position] = type;
        return position;
    }
    input(type, content = "value") {
        return this.slot("input", type, content);
    }
    captured(type, content = "value") {
        return this.slot("captureSlot", type, content);
    }
    local(type, content = "value") {
        return this.slot("local", type, content);
    }
    temporary(type, content = "value") {
        return this.slot("temporary", type, content);
    }
    // A return without a slot of its own names this one.
    output(type, content = "value") {
        return (this.out = this.slot("output", type, content));
    }

    // A module constant as the root of a place.
    constantPlace(constant, type, ...steps) {
        return [{ constant, type }, ...steps];
    }
    place([root, ...steps]) {
        let type = root.type ?? this.types[root];
        for (const [kind, first, next, members] of steps) {
            type = next ?? first;
            if (kind === "field") {
                client.fieldStep(this.draft, first, next);
            } else if (kind === "element") {
                client.elementStep(this.draft, first, next);
            } else if (kind === "constant") {
                client.constantStep(this.draft, first, next);
            } else if (kind === "arm") {
                client.armStep(this.draft, first);
            } else if (kind === "shared") {
                this.common(first, next, members);
            } else {
                client.targetStep(this.draft, first);
            }
        }
        return root.type === undefined
            ? client.place(this.draft, root, type)
            : client.constantPlace(this.draft, root.constant, type);
    }

    // A field that several members have. `members` has the position for each type, or null.
    common(name, type, members) {
        for (const [member, position] of members) {
            client.memberField(this.draft, member, position === null ? 0 : position + 1);
        }
        client.sharedStep(this.draft, name, type);
    }

    move(result, place) {
        client.moves(this.draft, result, this.place(place));
        return result;
    }
    copy(result, place) {
        client.copies(this.draft, result, this.place(place));
        return result;
    }
    lend(result, place, content = "change") {
        client.lends(this.draft, result, this.place(place), mode[content]);
        return result;
    }
    write(place, from) {
        client.writes(this.draft, this.place(place), from);
    }
    begin(result) {
        client.begins(this.draft, result, this.types[result]);
        return result;
    }
    complete(object) {
        client.completes(this.draft, object);
    }
    // A new loan for change of a place, in a temporary.
    pin(place, type) {
        const result = this.temporary(type, "read");
        client.pins(this.draft, result, this.place(place));
        return result;
    }
    unpin(pin) {
        client.unpins(this.draft, pin);
    }
    loan(place, type) {
        return this.lend(this.temporary(type, "change"), place);
    }

    // An operand is a place, an int32 as a constant, or { constant }.
    reads(...operands) {
        for (const operand of operands) {
            if (typeof operand === "number") {
                client.readsConstant(this.draft, this.program.number(operand));
            } else if (operand.constant !== undefined) {
                client.readsConstant(this.draft, operand.constant);
            } else {
                client.readsPlace(this.draft, this.place(operand));
            }
        }
    }
    compute(result, name, left, right, { type = "int32", wrapping = false } = {}) {
        this.reads(left, right);
        client.computes(this.draft, result, name, type, wrapping);
        return result;
    }
    computeOne(result, name, operand, type = "int32", wrapping = false) {
        this.reads(operand);
        client.computesOne(this.draft, result, name, type, wrapping);
        return result;
    }
    convert(result, from, to, operand) {
        this.reads(operand);
        client.converts(this.draft, result, from, to);
        return result;
    }
    bound(index, length) {
        this.reads(index, length);
        client.bounds(this.draft);
    }
    // `subject` is a numeric type, or truth, text or identity.
    compare(result, name, left, right, subject = "int32") {
        this.reads(left, right);
        client.compares(this.draft, result, name, subject);
        return result;
    }
    negate(result, operand) {
        this.reads(operand);
        client.negates(this.draft, result);
        return result;
    }
    // One of these types.
    testArm(result, place, ...types) {
        for (const type of types) {
            client.testedArm(this.draft, type);
        }
        client.testsArms(this.draft, result, this.place(place));
        return result;
    }

    // Whether the value has the fields of this record.
    testShape(result, place, shape) {
        client.testsShape(this.draft, result, this.place(place), shape);
        return result;
    }
    // A slot for each field.
    unpack(value, parts) {
        for (const part of parts) {
            client.part(this.draft, part);
        }
        client.unpacks(this.draft, value);
        return parts;
    }
    // `named` is a list of [position, slot].
    unpackList(value, { count = -1, width, named = [], skipped = -1, tail = -1 }) {
        for (const [position, slot] of named) {
            client.namedPart(this.draft, position, slot);
        }
        client.unpacksList(this.draft, value, count + 1, width, client.otherElements(skipped + 1, tail + 1));
    }

    inside(write) {
        client.opens(this.draft);
        write();
        client.ends(this.draft);
    }
    // The operand of the test is read after the blocks are written, because the client gathers it last.
    choose(test, yes, no = () => {}) {
        this.inside(yes);
        this.inside(no);
        this.reads(test);
        client.chooses(this.draft);
    }
    loop(body, step = () => {}) {
        const mark = client.loop(this.draft);
        this.inside(() => body(mark));
        this.inside(() => step(mark));
        client.repeats(this.draft, mark);
    }
    leave(result, from) {
        this.write([result], from);
        return this.end(result);
    }
    end(result = this.out ?? -1) {
        client.returns(this.draft, result + 1);
        return this.last();
    }
    break(mark) {
        client.breaks(this.draft, mark);
        return this.last();
    }
    continue(mark) {
        client.continues(this.draft, mark);
        return this.last();
    }

    // How many operations are written.
    count() {
        return client.operationCount(this.draft);
    }
    // The number of the operation that was written last.
    last() {
        return client.lastOperation(this.draft);
    }
    scope(body) {
        const mark = client.scope(this.draft);
        this.inside(() => body(mark));
        client.scoped(this.draft, mark);
        return mark;
    }
    // Each block is one scope, and the error of the handler belongs to the one of the handler.
    protect(body, handler, finalizer) {
        const pending = finalizer ? this.error(this.program.text) : -1,
            scoped = write => () => {
                this.scope(write);
            };
        return this.guard({
            body: scoped(body),
            handler:
                handler &&
                (() => {
                    let error;
                    this.scope(() => {
                        error = this.error(this.program.text);
                        handler(error);
                    });
                    return error;
                }),
            finalizer: finalizer && scoped(finalizer),
            pending,
        });
    }
    error(type) {
        return this.slot("errorSlot", type, "value");
    }
    // `handler` gives the slot of its error. Each of the three writes one scope.
    guard({ body, handler, finalizer, pending = -1 }) {
        let error = -1;
        this.inside(body);
        if (handler) {
            this.inside(() => {
                error = handler();
            });
        }
        if (finalizer) {
            this.inside(finalizer);
        }
        client.protects(this.draft, error + 1, finalizer ? pending + 1 : 0);
        return this.last();
    }
    // A body that can wait is a task or a sequence.
    suspends(form) {
        client.suspends(this.draft, ["ordinary", "task", "sequence", "asyncSequence"].indexOf(form));
        return this;
    }
    start() {
        client.starts(this.draft);
        return this.last();
    }
    await(task, result = -1) {
        client.awaits(this.draft, result + 1, task);
        return this.last();
    }
    yield(value) {
        client.yields(this.draft, value);
        return this.last();
    }
    raise(error) {
        client.raises(this.draft, error);
        return this.last();
    }

    // Hand-specified actions. Finish each alternative before its parent.
    actions(steps) {
        if (!steps.length) {
            return 0;
        }
        const work = steps.map(step =>
            step.first
                ? [step.flag, this.actions(step.first), this.actions(step.second)]
                : [this.places(step.place), step.type, (step.flag ?? -1) + 1, step.plain ?? false],
        );
        const first = client.pieceCount(this.draft);
        for (const args of work) {
            if (args.length === 3) {
                client.selectEnds(this.draft, ...args);
            } else {
                client.release(this.draft, ...args);
            }
        }
        return client.batch(this.draft, first);
    }
    places(place) {
        const key = JSON.stringify(place);
        if (!this.known.has(key)) {
            this.known.set(key, this.place(place));
        }
        return this.known.get(key);
    }
    // `exits` has a list of [operation, way, steps] for each scope, the root scope first.
    // A flag is { scope, start, set, clear } with lists of [operation, way, unless]. Without a scope it belongs to the root.
    facts({ exits = [], flags = [], previous = new Map(), open = new Set() }) {
        for (const [mark, list] of exits.entries()) {
            for (const [operation, way, steps] of list) {
                client.exit(this.draft, mark, operation, way, this.actions(steps));
            }
        }
        for (const { scope = 0, start = false, set, clear } of flags) {
            const first = client.changeCount(this.draft);
            for (const [value, events] of [
                [true, set],
                [false, clear],
            ]) {
                for (const [operation, event, unless = -1] of events) {
                    client.change(this.draft, operation, event, unless + 1, value);
                }
            }
            client.bit(this.draft, scope, start, first);
        }
        const last = this.last();
        for (let position = 0; position <= last; position += 1) {
            client.operationFacts(this.draft, this.actions(previous.get(position) ?? []), !open.has(position));
        }
    }

    take(inputs) {
        for (const input of inputs) {
            typeof input === "object"
                ? client.takeConstant(this.draft, input.constant)
                : client.take(this.draft, input);
        }
    }
    // A constant as an input is written { constant }.
    callExternal(target, inputs, result = -1) {
        this.take(inputs);
        client.callsExternal(this.draft, result + 1, target);
        return result;
    }
    callConstant(callee, inputs, result = -1) {
        this.take(inputs);
        client.callsConstant(this.draft, result + 1, callee);
        return result;
    }
    builtIn(name, type, inputs, result = -1) {
        this.take(inputs);
        client.callsBuiltIn(this.draft, result + 1, name, type);
        return result;
    }
    machine(name, type, inputs, result = -1, clone = -1) {
        this.take(inputs);
        client.machineCall(this.draft, result + 1, name, type, clone + 1);
        return result;
    }
    items(result, elements) {
        this.take(elements);
        client.buildsArray(this.draft, result, this.types[result]);
        return result;
    }
    fill(result) {
        client.fillsArray(this.draft, result, this.types[result]);
        return result;
    }
    widen(result, from, value) {
        this.take([value]);
        client.widens(this.draft, result, from, this.types[result]);
        return result;
    }
    writeConstant(place, constant) {
        client.writesConstant(this.draft, this.place(place), constant);
    }
    // The value of a constant of the module.
    call(target, inputs, result = -1) {
        this.take(inputs);
        client.callsInstance(this.draft, result + 1, target);
        return result;
    }
    callValue(callee, inputs, exclusive, result = -1) {
        this.take(inputs);
        client.callsValue(this.draft, result + 1, callee, exclusive);
        return result;
    }
    callMember(member, inputs, result = -1) {
        this.take(inputs);
        client.callsMember(this.draft, result + 1, member);
        return result;
    }
    // `captures` is a list of [value, place].
    close(result, body, captures) {
        for (const [from, place] of captures) {
            client.capture(this.draft, from, this.place(place));
        }
        client.closes(this.draft, result, body);
        return result;
    }
    show(result, delivery, from, content = "change") {
        client.shows(this.draft, result, delivery, from, mode[content]);
        return result;
    }

    // Control leaves a body only through a `Leave`. Without a result it is written here.
    done(name, result = -1, type = this.program.nothing, content = "value") {
        if (result < 0) {
            this.end();
        }
        return client.instance(
            this.program.builder,
            this.draft,
            name,
            result + 1,
            client.functionResult(result < 0 ? type : this.types[result], mode[content]),
        );
    }
    // The body is a template. `types` has the closed type for each open one.
    applied(name, result, types) {
        const projection = client.createProjection();
        for (const [open, closed] of types) {
            client.projects(projection, open, closed);
        }
        return client.applied(this.program.builder, this.draft, projection, name, result + 1);
    }
    doneClosure(result = -1, content = "value") {
        if (result < 0) {
            this.end();
        }
        return client.closure(
            this.program.builder,
            this.draft,
            result + 1,
            result < 0 ? this.program.nothing : this.types[result],
            mode[content],
        );
    }
}

const numbers = [
    "int8",
    "int16",
    "int32",
    "int64",
    "uint8",
    "uint16",
    "uint32",
    "uint64",
    "float16",
    "bfloat16",
    "float32",
    "float64",
];
const view = new DataView(new ArrayBuffer(8));
// The bits of a number, the high word first.
function bits(type, value) {
    if (type === "float64") {
        view.setFloat64(0, value);
        return [view.getUint32(0), view.getUint32(4)];
    }
    if (type === "float16") {
        view.setFloat16(0, value);
        return [0, view.getUint16(0)];
    }
    if (type === "bfloat16") {
        view.setFloat32(0, value);
        if (!Number.isNaN(value) && (view.getUint16(2) !== 0 || view.getFloat32(0) !== value)) {
            throw new Error("Inexact bfloat16 fixture");
        }
        return [0, view.getUint16(0)];
    }
    if (type === "float32") {
        view.setFloat32(0, value);
        return [0, view.getUint32(0)];
    }
    const width = BigInt(type.match(/\d+/)[0]),
        whole = BigInt.asUintN(Number(width), BigInt(value));
    return [Number(whole >> 32n), Number(whole & 0xffffffffn)];
}
function fromBits(type, high, low) {
    view.setUint32(0, high);
    view.setUint32(4, low);
    if (type === "float64") {
        return view.getFloat64(0);
    }
    if (type === "float16") {
        return view.getFloat16(6);
    }
    if (type === "bfloat16") {
        view.setUint32(0, low << 16);
        return view.getFloat32(0);
    }
    if (type === "float32") {
        return view.getFloat32(4);
    }
    const whole = (BigInt(high) << 32n) | BigInt(low),
        width = Number(type.match(/\d+/)[0]);
    const value = type.startsWith("u") ? whole : BigInt.asIntN(width, whole);
    return width === 64 ? value : Number(value);
}

export class Program {
    constructor() {
        this.builder = client.createBuilder();
        this.origins = 0;
        for (const name of ["truth", "text", "absence", "nothing"]) {
            this[name] = client[name](this.builder);
        }
        for (const name of numbers) {
            this[name] = client.numeric(this.builder, name);
        }
    }
    union(...arms) {
        for (const arm of [...arms].sort((a, b) => a - b)) {
            client.typeItem(this.builder, arm);
        }
        return client.union(this.builder);
    }
    array(element, length) {
        return client.array(this.builder, element, length);
    }
    list(element) {
        return client.listType(this.builder, element);
    }
    open() {
        return client.openType(this.builder);
    }
    sequence(payload) {
        return client.sequence(this.builder, payload);
    }
    task(payload) {
        return client.task(this.builder, payload);
    }
    word(payload) {
        return client.word(this.builder, payload);
    }
    failure() {
        return client.failure(this.builder);
    }
    view() {
        return client.view(this.builder);
    }
    // An input is a type, or [type, content].
    callable(inputs, result = this.nothing, content = "value") {
        for (const input of inputs) {
            const [type, content] = [input, "value"].flat();
            client.parameter(this.builder, type, mode[content]);
        }
        return client.callable(this.builder, result, mode[content]);
    }
    record(name, fields) {
        this.items(fields);
        return client.record(this.builder, name);
    }
    items(fields) {
        for (const [field, input] of Object.entries(fields)) {
            const [type, content] = [input, "value"].flat();
            client.field(this.builder, field, type, mode[content]);
        }
    }
    // A class that contains itself is declared first.
    declare() {
        return client.declaredClass(this.builder);
    }
    fields(type, name, fields) {
        this.items(fields);
        client.classFields(this.builder, type, name);
    }
    // A class with `@reference`.
    reference(name, fields) {
        client.byReference(this.builder, true);
        const type = this.record(name, fields);
        client.byReference(this.builder, false);
        return type;
    }
    // A part is [position of the field, type], or [kind, type] with the kind arm, elements or payload.
    cleanup(type, parts = [], hook = -1) {
        for (const [place, part] of parts) {
            typeof place === "number"
                ? client.fieldPart(this.builder, place, part)
                : client[place + "Part"](this.builder, part);
        }
        client.cleanup(this.builder, type, hook + 1);
    }
    delivery(concrete, seen, members) {
        for (const member of members) {
            client.member(this.builder, member);
        }
        return client.delivery(this.builder, concrete, seen);
    }
    code() {
        return new Code(this);
    }
    // Constants. The parts are constants.
    number(value, type = "int32") {
        return client.numberValue(this.builder, type, ...bits(type, value));
    }
    truthValue(value) {
        return client.truthValue(this.builder, value);
    }
    textValue(value) {
        return client.textValue(this.builder, value);
    }
    absent() {
        return client.absentValue(this.builder);
    }
    functionValue(type, target) {
        return client.functionValue(this.builder, type, target);
    }
    externalValue(type, target) {
        return client.externalValue(this.builder, type, target);
    }
    // `changes` has the constant for each position that is not zero.
    filled(type, changes) {
        for (const [position, value] of Object.entries(changes)) {
            client.changed(this.builder, Number(position), value);
        }
        return client.filled(this.builder, type);
    }
    aggregate(type, parts) {
        for (const part of parts) {
            client.component(this.builder, part);
        }
        return client.aggregate(this.builder, type);
    }
    constant(name, type, value) {
        return client.moduleConstant(this.builder, name, type, value);
    }
    // Evaluates a function without inputs. This uses the program up.
    evaluate(body, limits = {}) {
        return new Evaluation(this, body, limits);
    }
    // The value, or the outcome that is not one.
    value(body, limits) {
        const evaluation = this.evaluate(body, limits);
        const outcome = evaluation.run();
        return outcome === "produced" ? evaluation.value() : outcome;
    }
}

// Evaluates a function whose result has the type. `write` gives the place or the slot with the result.
export function result(program, type, write, limits) {
    const code = program.code(),
        out = code.output(type),
        from = write(code);
    code.leave(out, Array.isArray(from) ? code.copy(code.temporary(type), from) : from);
    return program.value(code.done("result", out), limits);
}
export const constant = (program, type, value) => ({ constant: program.number(value, type) });

const plenty = 4_000_000_000;

export class Evaluation {
    constructor(program, body, { steps = plenty, frames = plenty, bytes = plenty, lazy = false }) {
        this.names = new Map(numbers.map(name => [program[name], name]));
        this.truth = program.truth;
        this.session = client.begin(program.builder, body, lazy, client.createAccount(steps, frames, bytes));
        this.asked = [];
    }
    // Provides what is needed until there is another outcome. An overflow or a shortage is written after a colon.
    run() {
        for (;;) {
            this.outcome = client.go(this.session);
            if (this.outcome !== "instance" && this.outcome !== "constant") {
                break;
            }
            this.before = this.used();
            this.asked.push(this.outcome + " " + client.provide(this.session));
        }
        const fault = client.fault(this.session);
        return fault === "" ? this.outcome : this.outcome + ": " + fault;
    }
    used() {
        return [client.usedSteps(this.session), client.usedFrames(this.session), client.usedBytes(this.session)];
    }
    reason() {
        return client.reason(this.session);
    }
    requested() {
        return client.requested(this.session);
    }
    trail() {
        return Array.from({ length: client.trailCount(this.session) }, (_, at) => client.trailAt(this.session, at));
    }
    store() {
        return client.store(this.session);
    }
    // How often the second part of the first part repeats in the constant.
    depth() {
        let id = client.stored(this.session),
            depth = 0;
        for (; ; depth += 1) {
            const node = client.partAt(this.session, id, 0);
            if (client.form(this.session, node) === "absent") {
                return depth;
            }
            id = client.partAt(this.session, node, 1);
        }
    }
    // The constant of the result as a plain value. An array that is filled is { filled: { position: value } }.
    value() {
        if (!client.isValue(this.session)) {
            return undefined;
        }
        const outcome = client.store(this.session);
        return outcome === "stored" ? this.read(client.stored(this.session)) : outcome;
    }
    read(id) {
        const { session } = this,
            form = client.form(session, id),
            type = client.typeOf(session, id);
        const parts = () =>
            Array.from({ length: client.partCount(session, id) }, (_, at) => this.read(client.partAt(session, id, at)));
        if (form === "text") {
            return client.textOf(session, id);
        }
        if (form === "absent") {
            return null;
        }
        if (form === "aggregate") {
            return parts();
        }
        if (form === "filled") {
            const places = parts().map((_, at) => client.changeAt(session, id, at));
            if (places.some((place, at) => at !== 0 && place <= places[at - 1])) {
                throw new Error("The positions do not rise");
            }
        }
        if (form === "filled") {
            return {
                filled: Object.fromEntries(parts().map((value, at) => [client.changeAt(session, id, at), value])),
            };
        }
        if (type === this.truth) {
            return client.low(session, id) === 1;
        }
        const name = this.names.get(type);
        return name === undefined
            ? client.low(session, id)
            : fromBits(name, client.high(session, id), client.low(session, id));
    }
}

export const field = (position, type) => ["field", position, type];
export const element = (index, type) => ["element", index, type];
// An element whose index is a constant.
export const fixed = (constant, type) => ["constant", constant, type];
export const arm = type => ["arm", type];
export const shared = (name, type, members) => ["shared", name, type, members];
export const target = type => ["target", type];

// An account without an evaluation.
export class Account {
    constructor(steps, frames, bytes) {
        this.row = client.createAccount(steps, frames, bytes);
    }
    take(what, count) {
        return client.takes(this.row, what, count);
    }
    missing() {
        return [client.missing(this.row), client.missingCount(this.row)];
    }
    used() {
        return ["steps", "frames", "bytes"].map(what => client.taken(this.row, what));
    }
}
