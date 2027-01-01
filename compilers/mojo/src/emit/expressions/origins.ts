import { IdList } from "@base/identity/list";
import type { Id } from "@base/identity/id";
import { BindingRef } from "@core/bodies/structure";
import { is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Deref, type Use } from "@program/targets/control/events";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { loanMaybe, loanUnion, loanView, loanWide, loanForm } from "../../layout/loan.js";
import { absence, onlyArm } from "../../layout/union.js";
import { runtimeWithin, runtimeWithinmut, runtimeWithintext } from "../../runtime/catalog.js";
import type { Binding } from "../../tree/binding.js";
import { intrinsicStaticOrigin } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { Reference, type Receiver } from "../../tree/expression.js";
import { OriginOf, type Type } from "../../tree/type.js";
import { applied } from "../adapters/apply.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { type Held, heldAs, heldChange, heldRead, heldSpan, holding } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import type { Reading } from "../frame/source.js";

// The places that a loan from several branches can refer to.
export class Owners {
    private readonly type: TypeId;
    private readonly mode: PassingMode;
    private names: IdList<Binding>;
    private receiver: boolean;
    private changing: boolean;
    private known: boolean;

    constructor(type: TypeId, mode: PassingMode) {
        this.type = type;
        this.mode = mode;
        this.names = new IdList<Binding>();
        this.receiver = false;
        this.changing = false;
        this.known = !mode.owned();
    }

    // Each supplier is a place of this body. What a stored loan refers to has no name here.
    add(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use, source: TypeId): void {
        const count = rowCount(use.support);
        const none = absence(reading.program, source);
        if (!joins(frame.link, this.type, source) || (count === 0 && !use.literalLoanEscapes && !none)) {
            this.known = false;
            return;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const row = rowAt(use.support, i);
            const root = row.backing.root;
            for (let j: uint32 = 0; j < rowCount(row.backing.path); j += 1) {
                this.known = this.known && !is<Deref>(rowAt(row.backing.path, j));
            }
            if (!is<BindingRef>(root)) {
                continue;
            }
            if (!frame.declared(root)) {
                this.known = false;
                continue;
            }
            const home = frame.home(root);
            const place = frame.link.tree.expressions.at(home);
            const mode = reading.body.binding(root).mode;
            this.changing = this.changing || !mode.read();
            if (is<Receiver>(place)) {
                this.receiver = true;
            } else if (is<Reference>(place)) {
                this.append(place.binding);
            } else {
                this.known = false;
            }
        }
    }

    private append(this: mut<Owners>, name: Id<Binding>): void {
        for (let i: uint32 = 0; i < this.names.count(); i += 1) {
            if (this.names.at(i).same(name)) {
                return;
            }
        }
        this.names.append(name);
    }

    // origin_of(rows, spare)
    origin(link: mut<Link>): Id<Type> | null {
        const change = this.mode.mutable();
        if (!this.known) {
            return null;
        }
        if (!this.receiver && this.names.count() === 0) {
            return change ? null : link.plain(intrinsicStaticOrigin);
        }
        const run = link.tree.bindings.run(this.names);
        return link.plain(new OriginOf(this.receiver, run, this.changing && !change));
    }
}

// Whether a branch can give its loan in the type with the joined origin.
function joins(link: Link, type: TypeId, source: TypeId): boolean {
    const form = loanForm(link.program, type, false);
    if (link.inDevice() || form.same(loanUnion) || form.same(loanWide) || form.same(loanView)) {
        return false;
    }
    return source.same(type) ? !form.whole : form.same(loanMaybe) && armOf(link, type, source) !== null;
}

function armOf(link: Link, type: TypeId, source: TypeId): TypeId | null {
    const arm = onlyArm(link.program, type);
    return arm !== null && (absence(link.program, source) || source.same(arm)) ? arm : null;
}

// Shared proves that the owners keep the place. The loan gets their origin.
export function grant(link: mut<Link>, origin: Id<Type>, value: ExpressionId, held: Held): ExpressionId {
    if (held.same(heldSpan)) {
        const span = holding(link, value, heldSpan);
        const text = applied(link, runtimeWithintext, origin, span);
        return link.tree.asSpan(text);
    }
    if (!held.same(heldRead) && !held.same(heldChange)) {
        return holding(link, value, held);
    }
    return applied(link, held.same(heldChange) ? runtimeWithinmut : runtimeWithin, origin, value);
}

// The loan of one branch. Mojo makes the optional from its arm or from `None` by itself.
export function granted(
    link: mut<Link>,
    origin: Id<Type>,
    type: TypeId,
    source: TypeId,
    mode: PassingMode,
    value: ExpressionId,
): ExpressionId {
    if (absence(link.program, source)) {
        return link.tree.addExpression(absent);
    }
    const arm = armOf(link, type, source);
    const held = heldAs(link, arm === null ? type : arm, mode);
    return grant(link, origin, value, held);
}
