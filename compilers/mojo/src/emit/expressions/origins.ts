import { viewPosition } from "../values/choice.js";
import { Declare } from "@core/bodies/statements";
import { CapturedOrigins } from "../types/receiver.js";
import { projectField } from "./projection.js";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Id } from "@base/identity/id";
import { Call, Cast, Conditional, Coalesce, type FunctionValue, type ExpressionKind } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { ClosureKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import type { Invocation, Signature } from "@program/targets/control/bodies";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import {
    ArmPath,
    SavedIndex,
    Deref,
    FieldPath,
    type Location,
    type Support,
    type Use,
    type Suspension,
} from "@program/targets/control/events";
import { mutablePassing, type PassingMode, readPassing, type TypeId } from "@types/rows/type-rows";
import { loanMaybe, loanUnion, loanView, loanWide, loanForm } from "../../layout/loan.js";
import { absence, dispatched, onlyArm, scalar } from "../../layout/union.js";
import { runtimeLendany, runtimeWithin, runtimeWithinmut, runtimeWithintext } from "../../runtime/catalog.js";
import type { Binding } from "../../tree/binding.js";
import {
    Intrinsic,
    intrinsicRead,
    intrinsicRebindVar,
    intrinsicReceiver,
    intrinsicStaticOrigin,
} from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { Member, Receiver, Reference, type Expression } from "../../tree/expression.js";
import { Associated, LoanOrigin, OriginOfPlaces, originRead, readOrigin, type Type } from "../../tree/type.js";
import type { Tree } from "../../tree/tree.js";
import { applied } from "../adapters/apply.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { type Held, heldAs, heldChange, heldRead, heldSpan, heldValue, holding, rebound } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import type { Reading } from "../frame/source.js";
import { captureSlot, lends } from "../types/environment.js";
import { cellInput, changesLoans, lent, interfaceLoan, loanRecord, readLoan, readsLoans } from "../types/typing.js";

// The places that one loan can refer to.
export class Owners {
    private readonly mode: PassingMode;
    private names: IdList<Expression>;
    // The records with the loans that lead to a place: one for the receiver, or the binding.
    private records: Uint32Vector;
    private projected: IdList<Type>;
    private changing: boolean;
    private known: boolean;

    constructor(mode: PassingMode) {
        this.mode = mode;
        this.names = new IdList<Expression>();
        this.records = new Uint32Vector(0xffff_ffff);
        this.projected = new IdList<Type>();
        this.changing = false;
        this.known = !mode.owned();
    }

    // One branch of a choice.
    branch(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use, type: TypeId, source: TypeId): void {
        const expression = reading.body.expression(use.expression);
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
        if (!expression.reachable || absence(reading.program, source)) {
            return;
        }
        if (this.mode.read() && is<Conditional<Use>>(node)) {
            this.branch(reading, frame, node.yes, type, reading.body.expression(node.yes.expression).type);
            this.branch(reading, frame, node.no, type, reading.body.expression(node.no.expression).type);
            return;
        }
        if (!joins(frame.link, type, source, this.mode.read())) {
            this.known = false;
            return;
        }
        const form = loanForm(reading.program, type, false);
        if (
            is<Cast<Use>>(node) &&
            node.numeric === null &&
            node.delivery === null &&
            (form.same(loanMaybe) || (this.mode.read() && (form.same(loanUnion) || form.same(loanWide))))
        ) {
            const inner = reading.body.expression(node.value.expression).type;
            this.branch(reading, frame, node.value, type, inner);
        } else if (is<Call<Use, Invocation>>(node) && is<CallSignature>(node.target.signature) && this.mode.read()) {
            this.call(reading, frame, node, node.target.signature);
        } else {
            this.add(reading, frame, use);
        }
    }

    // Include only the arguments named by the result binding, never a temporary for the call.
    call(
        this: mut<Owners>,
        reading: Reading,
        frame: mut<Frame>,
        call: Call<Use, Invocation>,
        signature: CallSignature,
    ): void {
        const origins = reading.program.types.binding(signature.origins);
        for (let i: uint32 = 0; i < origins.count(); i += 1) {
            const row = origins.at(i);
            const position = row.parameter;
            const input: borrow<Use | null> = position === null ? call.receiver : rowAt(call.inputs, position);
            if (input === null) {
                this.known = false;
            } else if (row.carried) {
                this.carried(reading, frame, input);
            } else {
                this.add(reading, frame, input);
            }
        }
    }

    // The type of a Keep at function entry cannot mention a local declared later.
    entry(this: mut<Owners>, reading: Reading, frame: mut<Frame>, id: BindingRef): Id<Type> | null {
        const support: borrow<List<Support>> = reading.body.binding(id).storage.support;
        let supplied = false;
        for (let i: uint32 = 0; i < rowCount(support); i += 1) {
            const row = rowAt(support, i);
            const root = row.backing.root;
            if (is<BindingRef>(root) && root.position === id.position) {
                continue;
            }
            if (!row.rights.read()) {
                return null;
            }
            if (reading.body.canSuspend) {
                if (!is<BindingRef>(root) || rowAt(frame.storage, root.position).field === null) {
                    return null;
                }
                // The step borrows its frame. The Keep in that field owns the whole backing.
                const field = frame.home(root);
                if (!this.has(frame.link, field)) {
                    this.names.append(field);
                }
                this.changing = true;
            } else if (!this.fromInput(reading, frame, row.backing)) {
                return null;
            }
            supplied = true;
        }
        return supplied ? this.origin(frame.link) : null;
    }

    // A local reference can name the input from which it was initialized. Never emit the initializer here.
    private fromInput(this: mut<Owners>, reading: Reading, frame: mut<Frame>, place: Location): boolean {
        const root = place.root;
        if (!is<BindingRef>(root)) {
            return false;
        }
        const binding = reading.body.binding(root);
        if (!binding.mode.read() || binding.mutable) {
            return false;
        }
        if (isInput(reading.body.signature, root)) {
            if (!ownedPath(reading, place)) {
                return false;
            }
            this.place(reading, frame, place, false);
            return true;
        }
        const declaration = binding.declaration;
        if (
            declaration === null ||
            (rowCount(place.path) !== 0 && !(rowCount(place.path) === 1 && is<Deref>(rowAt(place.path, 0))))
        ) {
            return false;
        }
        const statement = reading.body.statement(declaration);
        if (!is<Declare<Use>>(statement.kind) || statement.kind.initial === null) {
            return false;
        }
        const initial: borrow<Location | null> = reading.body.place(statement.kind.initial);
        if (initial === null || !is<BindingRef>(initial.root) || !isInput(reading.body.signature, initial.root)) {
            return false;
        }
        const input = reading.body.binding(initial.root);
        if (!input.mode.read() || input.mutable || !ownedPath(reading, initial)) {
            return false;
        }
        this.place(reading, frame, initial, false);
        return true;
    }

    // The suppliers of one loan. Shared names them by their place in this body.
    add(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use): void {
        const own: borrow<Location | null> = reading.body.place(use);
        if (own !== null && this.saved(reading, frame, own)) {
            return;
        }
        if (own !== null && ownedPath(reading, own)) {
            this.place(reading, frame, own, false);
            return;
        }
        const count = rowCount(use.support);
        for (let i: uint32 = 0; i < count; i += 1) {
            const backing: borrow<Location> = rowAt(use.support, i).backing;
            // The object keeps the place through the loan in one field, which the place names.
            if (own !== null && throughField(reading, backing, own)) {
                this.place(reading, frame, own, true);
            } else {
                this.place(reading, frame, backing, false);
            }
        }
        const place: borrow<Location | null> = reading.body.place(use);
        if (count !== 0 || use.literalLoanEscapes) {
            return;
        }
        if (place === null) {
            this.known = false;
        } else {
            this.place(reading, frame, place, false);
        }
    }

    // An arm-local result does not exist when the join is declared. The checked result supplies its owner.
    private temporary(this: mut<Owners>, reading: Reading, frame: mut<Frame>, root: BindingRef): boolean {
        const support: borrow<List<Support>> = reading.body.binding(root).storage.support;
        let found = false;
        for (let i: uint32 = 0; i < rowCount(support); i += 1) {
            const row = rowAt(support, i);
            if (rowCount(row.part) !== 0) {
                continue;
            }
            if (!row.rights.read()) {
                this.known = false;
                return true;
            }
            this.place(reading, frame, row.backing, false);
            found = true;
        }
        return found;
    }

    // A read alias already names its owner. For a saved optional, query the type of its payload.
    private saved(this: mut<Owners>, reading: Reading, frame: mut<Frame>, place: Location): boolean {
        const root = place.root;
        if (!this.mode.read() || !is<BindingRef>(root) || frame.kept(root)) {
            return false;
        }
        const binding = reading.body.binding(root);
        if (!binding.mode.read() || (frame.alias(root) !== 0 && !isInput(reading.body.signature, root))) {
            return false;
        }
        const first: uint32 = rowCount(place.path) !== 0 && is<Deref>(rowAt(place.path, 0)) ? 1 : 0;
        if (!frame.declared(root)) {
            if (binding.declaration !== null || binding.mutable || !insideOwner(place, first)) {
                return false;
            }
            return this.temporary(reading, frame, root);
        }
        if (
            isInput(reading.body.signature, root) &&
            cellInput(frame.link, binding.type, binding.mode) &&
            insideOwner(place, first)
        ) {
            const name = frame.name(root);
            this.projected.append(frame.link.plain(new LoanOrigin(name, false, null)));
            return true;
        }
        const form = loanForm(reading.program, binding.type, false);
        const home = frame.home(root);
        if (frame.references.at(root.position) !== 0 && !isInput(reading.body.signature, root)) {
            if (!insideOwner(place, first)) {
                return false;
            }
            if (!this.has(frame.link, home)) {
                this.names.append(home);
            }
            return true;
        }
        const value = frame.link.tree.expressions.at(home);
        if (!is<Reference>(value) || frame.link.tree.loanOf(home) !== null) {
            return false;
        }
        const optional = form.same(loanMaybe);
        let position: uint32 | null = null;
        if (optional) {
            if (!insideOwner(place, first)) {
                return false;
            }
        } else {
            if (
                (!form.same(loanUnion) && !form.same(loanWide)) ||
                first >= rowCount(place.path) ||
                frame.link.names.structs.at(binding.type).readName === null
            ) {
                return false;
            }
            const step = rowAt(place.path, first);
            if (!is<ArmPath>(step)) {
                return false;
            }
            position = viewPosition(frame.link, binding.type, step.type);
            if (position === null) {
                return false;
            }
            // A read companion gives a borrowed arm and the read loans inside it the same origin.
            if (!insideOwner(place, first + 1)) {
                const last = rowCount(place.path) - 1;
                if (
                    !carries(frame.link, step.type) ||
                    last !== first + 2 ||
                    !is<FieldPath>(rowAt(place.path, first + 1)) ||
                    !is<Deref>(rowAt(place.path, last))
                ) {
                    return false;
                }
            }
        }
        const arm = position === null ? null : readOrigin(position);
        for (let i: uint32 = 0; i < this.projected.count(); i += 1) {
            const old = frame.link.tree.types.at(this.projected.at(i)).name;
            if (is<LoanOrigin>(old) && old.source.same(value.binding)) {
                const previous = old.arm;
                if (arm === null ? previous === null : previous !== null && previous.name === arm.name) {
                    return true;
                }
            }
        }
        this.projected.append(frame.link.plain(new LoanOrigin(value.binding, optional, arm)));
        return true;
    }

    // The loans that a record brings along: reader.origin_r
    carried(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use): void {
        const expression = reading.body.expression(use.expression);
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
        if (!expression.reachable || absence(reading.program, expression.type)) {
            return;
        }
        if (this.mode.read()) {
            if (is<Cast<Use>>(node) && node.numeric === null && node.delivery === null) {
                this.carried(reading, frame, node.value);
                return;
            }
            if (is<Conditional<Use>>(node)) {
                this.carried(reading, frame, node.yes);
                this.carried(reading, frame, node.no);
                return;
            }
            if (is<Coalesce<Use>>(node)) {
                this.carried(reading, frame, node.left);
                this.carried(reading, frame, node.fallback);
                return;
            }
        }
        if (
            this.mode.read() &&
            is<Cast<Use>>(node) &&
            node.delivery !== null &&
            !node.value.mode.owned() &&
            frame.link.layout.views.receivers(reading.program.delivery(node.delivery).seen) !== 0
        ) {
            this.add(reading, frame, node.value);
            return;
        }
        if (
            this.mode.read() &&
            is<Call<Use, Invocation>>(node) &&
            is<CallSignature>(node.target.signature) &&
            !changesLoans(frame.link, expression.type) &&
            reading.program.types.binding(node.target.signature.origins).count() !== 0
        ) {
            this.call(reading, frame, node, node.target.signature);
            return;
        }
        const place: borrow<Location | null> = reading.body.place(use);
        if (place === null || !is<BindingRef>(place.root) || !frame.declared(place.root)) {
            this.known = false;
            return;
        }
        const type = reading.body.binding(place.root).type;
        if (!carries(frame.link, type)) {
            this.known = false;
            return;
        }
        const home = frame.home(place.root);
        const record = frame.link.tree.expressions.at(home);
        this.bring(record);
    }

    private place(this: mut<Owners>, reading: Reading, frame: mut<Frame>, location: Location, held: boolean): void {
        const root = location.root;
        if (!is<BindingRef>(root)) {
            // A constant lives as long as the program.
            return;
        }
        if (!frame.declared(root)) {
            this.known = false;
            return;
        }
        const home = frame.home(root);
        const row = reading.body.binding(root);
        const first = loanStep(reading, location);
        for (let i = first; i < rowCount(location.path) && !held; i += 1) {
            if (is<Deref>(rowAt(location.path, i))) {
                const record = frame.link.tree.expressions.at(home);
                this.follow(frame.link, record, row.type);
                return;
            }
        }
        if (interfaceLoan(frame.link, row.type, row.mode)) {
            const value = frame.link.tree.expressions.at(home);
            this.follow(frame.link, value, row.type);
            return;
        }
        // A view of a union is a variable of the function.
        this.changing = this.changing || !row.mode.read() || loanForm(reading.program, row.type, false).whole;
        // A Keep ends its value as a whole, so that its fields have no origin of their own.
        const place = frame.kept(root) ? home : fieldsOf(frame, location, first, row.type, home);
        if (!this.has(frame.link, place)) {
            this.names.append(place);
        }
    }

    private has(link: Link, place: ExpressionId): boolean {
        for (let i: uint32 = 0; i < this.names.count(); i += 1) {
            if (samePlace(link.tree, this.names.at(i), place)) {
                return true;
            }
        }
        return false;
    }

    // A loan behind a stored one has the origin that the record carries: types.origin_r
    private follow(this: mut<Owners>, link: Link, place: Expression, type: TypeId): void {
        if (this.mode.mutable() || !carries(link, type)) {
            this.known = false;
        } else {
            this.bring(place);
        }
    }

    private bring(this: mut<Owners>, place: Expression): void {
        if (is<Receiver>(place)) {
            this.carry(1);
        } else if (is<Reference>(place)) {
            this.carry(place.binding.position + 2);
        } else {
            this.known = false;
        }
    }

    private carry(this: mut<Owners>, record: uint32): void {
        for (let i: uint32 = 0; i < this.records.count(); i += 1) {
            if (this.records.at(i) === record) {
                return;
            }
        }
        this.records.append(record);
    }

    // origin_of(rows, spare)
    origin(link: mut<Link>): Id<Type> | null {
        const change = this.mode.mutable();
        if (!this.known) {
            return null;
        }
        if (this.names.count() === 0 && this.records.count() === 0 && this.projected.count() === 0) {
            return change ? null : link.plain(intrinsicStaticOrigin);
        }
        let places = new IdList<Type>();
        for (let i: uint32 = 0; i < this.records.count(); i += 1) {
            places.append(carriedRead(link, this.records.at(i)));
        }
        for (let i: uint32 = 0; i < this.projected.count(); i += 1) {
            places.append(this.projected.at(i));
        }
        if (this.names.count() === 0 && places.count() === 1) {
            return places.at(0);
        }
        for (let i: uint32 = 0; i < this.names.count(); i += 1) {
            const name = this.names.at(i);
            const place = placeName(link, name);
            if (place === null) {
                return null;
            }
            // A span has no place in memory. It names the origin of its bytes: left.origin
            places.append(link.tree.form(name).textSpan ? link.plain(new Associated(place, "origin")) : place);
        }
        const run = link.tree.types.run(places);
        return link.plain(new OriginOfPlaces(run, this.changing && !change));
    }
}

// The path of a lent input starts with its loan. The loan lasts as long as the function, so that the input names it.
function loanStep(reading: Reading, place: Location): uint32 {
    const root = place.root;
    return is<BindingRef>(root) &&
        !reading.body.binding(root).mode.owned() &&
        isInput(reading.body.signature, root) &&
        rowCount(place.path) !== 0 &&
        is<Deref>(rowAt(place.path, 0))
        ? 1
        : 0;
}

// Whether the owner is a whole object and the place starts with one of its fields: this behind this.inputs
function throughField(reading: Reading, owner: Location, place: Location): boolean {
    const root = owner.root;
    const other = place.root;
    const first = loanStep(reading, place);
    return (
        is<BindingRef>(root) &&
        is<BindingRef>(other) &&
        root.position === other.position &&
        rowCount(owner.path) <= loanStep(reading, owner) &&
        rowCount(place.path) > first &&
        is<FieldPath>(rowAt(place.path, first))
    );
}

// The choice already evaluated its place. Naming the owner requires no second index or payload access.
function insideOwner(place: Location, first: uint32): boolean {
    for (let i = first; i < rowCount(place.path); i += 1) {
        const step = rowAt(place.path, i);
        if (!is<FieldPath>(step) && !is<SavedIndex>(step) && !is<ArmPath>(step)) {
            return false;
        }
    }
    return true;
}

// Whether the place is an input or an owned local, or a field inside it.
function ownedPath(reading: Reading, place: Location): boolean {
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return false;
    }
    if (!reading.body.binding(root).mode.owned() && !isInput(reading.body.signature, root)) {
        return false;
    }
    for (let i = loanStep(reading, place); i < rowCount(place.path); i += 1) {
        if (!is<FieldPath>(rowAt(place.path, i))) {
            return false;
        }
    }
    return true;
}

function isInput(signature: Signature, id: BindingRef): boolean {
    const receiver = signature.receiver;
    if (receiver !== null && receiver.position === id.position) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        if (rowAt(signature.parameters, i).position === id.position) {
            return true;
        }
    }
    return false;
}

// Whether a value of the type names the origin of its loans for reading.
function carries(link: Link, type: TypeId): boolean {
    return readsLoans(link, type) && (loanRecord(link, type) || dispatched(link.program.types.kind(type)));
}

function carriedRead(link: mut<Link>, record: uint32): Id<Type> {
    if (record === 1) {
        return link.plain(originRead);
    }
    const owner = link.plain(new Id<Binding>(record - 2));
    return link.plain(new Associated(owner, originRead.name));
}

// Whether a branch can give its loan in the type with the joined origin.
function joins(link: Link, type: TypeId, source: TypeId, read: boolean): boolean {
    const form = loanForm(link.program, type, false);
    if (link.inDevice() || form.same(loanView)) {
        return false;
    }
    if (readsLoans(link, type) || changesLoans(link, type)) {
        // The record names its own loans in the same type.
        return false;
    }
    if (form.same(loanUnion) || form.same(loanWide)) {
        return read;
    }
    return source.same(type)
        ? !form.whole || form.same(loanMaybe)
        : form.same(loanMaybe) && armOf(link, type, source) !== null;
}

function armOf(link: Link, type: TypeId, source: TypeId): TypeId | null {
    const arm = onlyArm(link.program, type);
    return arm !== null && (absence(link.program, source) || source.same(arm)) ? arm : null;
}

// The fields of the path up to the first element, payload or other step that Mojo follows by itself.
function fieldsOf(
    frame: mut<Frame>,
    location: Location,
    first: uint32,
    root: TypeId,
    home: ExpressionId,
): ExpressionId {
    let type = root;
    let place = home;
    for (let i = first; i < rowCount(location.path); i += 1) {
        const step = rowAt(location.path, i);
        if (!is<FieldPath>(step)) {
            return place;
        }
        // The object is taken apart or not finished yet: its fields are variables of their own.
        const owner = location.root;
        const part =
            i === 0 && is<BindingRef>(owner)
                ? frame.unfinished(owner, step.index)
                : frame.unfinished(place, step.index);
        if (part !== null) {
            place = part;
            type = step.type;
            continue;
        }
        const field = projectField(frame, type, step.index, place);
        if (!is<Member>(frame.link.tree.expressions.at(field))) {
            return place;
        }
        place = field;
        type = step.type;
    }
    return place;
}

function samePlace(tree: Tree, left: ExpressionId, right: ExpressionId): boolean {
    const a = tree.expressions.at(left);
    const b = tree.expressions.at(right);
    if (is<Member>(a)) {
        return is<Member>(b) && a.name === b.name && samePlace(tree, a.value, b.value);
    }
    if (is<Reference>(a)) {
        return is<Reference>(b) && a.binding.same(b.binding);
    }
    return is<Receiver>(a) && is<Receiver>(b);
}

// self.rows. Null for a place without a name of its own.
function placeName(link: mut<Link>, value: ExpressionId): Id<Type> | null {
    const kept = link.tree.keptIn(value);
    const row = link.tree.expressions.at(kept ?? value);
    if (is<Receiver>(row)) {
        return link.plain(intrinsicReceiver);
    }
    if (is<Reference>(row)) {
        return link.plain(row.binding);
    }
    if (!is<Member>(row)) {
        return null;
    }
    const name = row.name;
    const holder = link.tree.keptIn(row.value);
    if (holder !== null) {
        // The local is not the value itself but a Keep around it.
        return placeName(link, holder);
    }
    const owner = placeName(link, row.value);
    return owner === null ? null : link.plain(new Associated(owner, name));
}

// Whether the value is the only place of the origin, so that a plain loan has it already.
function exact(tree: Tree, origin: Id<Type>, value: ExpressionId): boolean {
    const name = tree.types.at(origin).name;
    return is<OriginOfPlaces>(name) && name.places.count === 1 && named(tree, tree.types.item(name.places, 0), value);
}

function named(tree: Tree, place: Id<Type>, value: ExpressionId): boolean {
    const name = tree.types.at(place).name;
    const row = tree.expressions.at(value);
    if (is<Associated>(name)) {
        return is<Member>(row) && row.name === name.name && named(tree, name.owner, row.value);
    }
    if (is<Id<Binding>>(name)) {
        return is<Reference>(row) && row.binding.same(name);
    }
    return is<Receiver>(row);
}

// Whether the origin names the value or an object that it is a field of. Mojo converts such a place by itself.
export function covers(tree: Tree, origin: Id<Type>, value: ExpressionId): boolean {
    const name = tree.types.at(origin).name;
    if (!is<OriginOfPlaces>(name)) {
        return false;
    }
    let place = value;
    while (true) {
        for (let i: uint32 = 0; i < name.places.count; i += 1) {
            if (named(tree, tree.types.item(name.places, i), place)) {
                return true;
            }
        }
        const row = tree.expressions.at(place);
        if (!is<Member>(row)) {
            return false;
        }
        place = row.value;
    }
}

// Shared proves that the owners keep the place. The loan gets their origin.
export function grant(link: mut<Link>, origin: Id<Type>, value: ExpressionId, held: Held): ExpressionId {
    if (held.same(heldSpan)) {
        const span = holding(link, value, heldSpan);
        const text = applied(link, runtimeWithintext, origin, span);
        return link.tree.asSpan(text);
    }
    const parameter = held.parameter;
    if (parameter !== null) {
        const name = link.tree.types.at(origin).name;
        const erased = is<Intrinsic>(name) && name.name === intrinsicRead.name;
        if (link.tree.loanOf(value) === null && (erased || covers(link.tree, origin, value))) {
            const lent = applied(link, runtimeLendany, origin, value);
            return link.tree.asLoan(lent, parameter);
        }
        const loan = holding(link, value, held);
        const type = readLoan(link, parameter, origin);
        const given = rebound(link, intrinsicRebindVar, type, loan);
        return link.tree.asLoan(given, parameter);
    }
    if ((!held.same(heldRead) && !held.same(heldChange)) || exact(link.tree, origin, value)) {
        return holding(link, value, held);
    }
    return applied(link, held.same(heldChange) ? runtimeWithinmut : runtimeWithin, origin, value);
}

// The loan that all branches give.
export class JoinedLoan implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly mode: PassingMode;
    readonly origin: Id<Type>;

    constructor(type: TypeId, mode: PassingMode, origin: Id<Type>) {
        this.type = type;
        this.mode = mode;
        this.origin = origin;
    }
}

// The loan of one branch. Mojo makes the optional from its arm or from `None` by itself.
export function granted(link: mut<Link>, joined: JoinedLoan, source: TypeId, value: ExpressionId): ExpressionId {
    if (absence(link.program, source)) {
        return link.tree.addExpression(absent);
    }
    if (source.same(joined.type) && loanForm(link.program, source, false).same(loanMaybe)) {
        const optional = lent(link, source, false, joined.origin);
        return rebound(link, intrinsicRebindVar, optional, value);
    }
    const arm = armOf(link, joined.type, source);
    const held = heldAs(link, arm === null ? joined.type : arm, joined.mode);
    return grant(link, joined.origin, value, held);
}

// A frame and a captured record with loans keep the erased origins.
export function capturedOrigins(reading: Reading, frame: mut<Frame>, node: FunctionValue<Use>): CapturedOrigins {
    const none = new CapturedOrigins(null, null);
    const target = node.functionId;
    if (!is<Id<ClosureKey>>(target) || frame.link.inDevice() || reading.body.canSuspend) {
        return none;
    }
    let reads = new Owners(readPassing);
    let changes = new Owners(mutablePassing);
    for (let i: uint32 = 0; i < rowCount(node.captures); i += 1) {
        const slot = captureSlot(frame.link, target, i);
        const held = heldAs(frame.link, slot.type, slot.content);
        if (readsLoans(frame.link, slot.type) || changesLoans(frame.link, slot.type)) {
            return none;
        }
        if (held.same(heldValue)) {
            if (!slot.content.owned() && !scalar(reading.program.types.kind(slot.type))) {
                return none;
            }
            continue;
        }
        const capture = rowAt(node.captures, i);
        if (held.same(heldChange)) {
            changes.add(reading, frame, capture);
        } else {
            reads.add(reading, frame, capture);
        }
    }
    // An arrow without a loan can share its type with one that has a loan.
    const read = lends(frame.link, target, false) ? reads.origin(frame.link) : frame.link.plain(intrinsicStaticOrigin);
    const change = lends(frame.link, target, true) ? changes.origin(frame.link) : null;
    if (read === null || (lends(frame.link, target, true) && change === null)) {
        return none;
    }
    return new CapturedOrigins(read, change);
}

// The suppliers of the loan that a call gives, from the origins of its signature.
export function calledOrigin(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    mode: PassingMode,
    held: Held,
): Id<Type> | null {
    const signature = call.target.signature;
    if (frame.link.inDevice() || !is<CallSignature>(signature)) {
        return null;
    }
    if (held.same(heldValue)) {
        const type = signature.result;
        if (
            !mode.owned() ||
            !loanRecord(frame.link, type) ||
            !readsLoans(frame.link, type) ||
            changesLoans(frame.link, type) ||
            frame.link.names.families.applied(type) ||
            reading.program.types.binding(signature.origins).count() === 0
        ) {
            return null;
        }
        let retained = new Owners(readPassing);
        retained.call(reading, frame, call, signature);
        return retained.origin(frame.link);
    }
    if (mode.mutable() || readsLoans(frame.link, signature.result) || changesLoans(frame.link, signature.result)) {
        // Mojo refuses a second element of the same list for change in one call.
        return null;
    }
    let owners = new Owners(mode);
    owners.call(reading, frame, call, signature);
    return owners.origin(frame.link);
}
