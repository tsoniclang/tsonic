import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Location, Use, Event, MeasuredLength } from "@program/targets/control/events";

/** [lld] Choose the original local or backing, then call projection once per component of the saved path. SelectOnly never reads the occupant. Carry the root binding or module constant type along the selected path. Each component supplies the type for the following projection. */
export function selectPlace(frame: mut<Frame>, source: Source, place: Location, root: uint32): uint32 {
    design();
}

/** [lld] Preserve the actual place for Lend and SelectOnly. A tag test uses the original union. Only a typed loan destination requires a descriptor. Apply CopyValue or MoveValue once. Distinguish a narrowed payload from a whole union. Read a narrowed union loan with the arm-specific typed read. Only a complete tagged result uses its union type’s Read method. */
export function observe(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Put a required observation or stable coordinate into the named binding. Use the destination binding's physical representation. A value home for a union receives the selected member or union before later arguments run, even when the consumer borrows it. A managed loan saved for lending retains its descriptor by value. A suspended save of a byref location also uses retainLocal. Keep the location for a mutable source. An unchanged readonly collection descriptor can itself be saved by value when the original address is not required. Never bind a ref to the descriptor as though it were the referent. When a call creates an owner whose whole place is lent, keep that owner in the named home if it has a physical or semantic end, even without a second observation save. No managed byref survives a pause. Stabilize a named owning root before saving a suspended or captured loan. A whole slot with a descriptor is already stable. A copied observation belongs to its own cell. A borrowed Slice or UnionLoan stays a descriptor at a saved handoff. Narrowing a Slice to a span here would lose its backing before a field store. Forward an existing Loan directly, without another address getter. Before a pending getter projects a field of a normal local, retain its selected binding root with stableHome. A ref local cannot be the root of a getter. A saved loan marked storedLoan must keep a stable descriptor before a later projection. Use the selected whole backing of the operand without walking intermediate loans. Evaluate a call once before reusing that backing. When Use.save is null, write a direct operand unless the C# representation independently requires a home. The shared compiler owns single-use and ordering evidence. Use retainedLoan for the saved byref, including a base used to supply a borrowed interface. A loan result whose support proves lifetime alone keeps its actual descriptor. Never invoke the call again or substitute the supporting owner. */
export function save(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Check the evaluated operands at the original fault site only for the selected policy. Preserve the unsigned boundary and inclusion rule. A split with its own possible failure checks through the end. Record a native or impossible failure at the bound itself, even when a proof removes the check. */
export function checkBound(frame: mut<Frame>, source: Source, event: Event, index: uint32, length: uint32): void {
    design();
}

/** [lld] Read the root and every supplied component, preserving its native type and ref identity. */
export function location(frame: mut<Frame>, source: Source, place: Location): uint32 {
    design();
}

/** [lld] Save the extent of the already evaluated collection in the measured home, after the selected index and before comparison. */
export function measured(frame: mut<Frame>, source: Source, length: MeasuredLength, receiver: uint32): uint32 {
    design();
}

/** [lld] A saved read may use a CLR reference only for an addressed input, selected projection or byref result. Use the same classification for conditional places and saves. */
export function addressable(source: Source, use: Use): boolean {
    design();
}

/** [lld] Emit the selected completion after evaluating the operand. Keep a direct expression when the projected path emits no work. Otherwise consume a void call or preserve a single value or reference before running cleanup. Never repeat the call. An owned invocation result with a selected save must be declared before invocation cleanup that names it. Use the caller’s scoped resultHome instead of another temporary. Return the same home to save. A null arm point means no installation. Preserve an actual result before emitting any nonempty work. If the call and its observation share a point, the invocation first binds the result to Frame.resultHome, then runs the completion. A completion with no emitted work leaves materialization to the ordinary save. */
export function finishValue(
    frame: mut<Frame>,
    source: Source,
    at: Point | null,
    value: uint32,
    reference: string,
): uint32 {
    design();
}
