import type { Invocation } from "@program/targets/control/bodies";
import type { Read, Call } from "@core/bodies/expressions";
import type { BindingRef } from "@core/bodies/structure";
import type { TypeId } from "@types/rows/type-rows";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Location, Use } from "@program/targets/control/events";
import { design } from "../../../design.js";

// At a stored-loan boundary expose an existing whole field cell as a normal descriptor. Reborrow the cell directly, without a projection object.
/** [lld] Choose the original local or backing, then call projection once per component of the saved path. SelectOnly never reads the occupant. Carry the root binding or module constant type along the selected path. Each component supplies the type for the following projection. */
export function selectPlace(frame: mut<Frame>, source: Source, place: Location, root: uint32): uint32 {
    design();
}

/** [lld] Follow only a field and single-owner ref steps to a named root. An evaluated index, invocation, conversion, take or descriptor requires its own observation. */
function fieldPlace(frame: Frame, index: uint32): boolean {
    design();
}

/** [lld] Verify the operand has only a compiler-created save with no independent identity, release, mediation or retention. */
function confinedInput(source: Source, use: Use, field: boolean, converted: boolean): boolean {
    design();
}

/** [lld] Fold only an unbroken suffix of anonymous saves belonging to the actual call. Keep all ownership, guard and failure edges. The converted value must be a fresh construction delivered by value. */
export function presentArguments(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: mut<uint32[]>,
): void {
    design();
}

/** [lld] Deliver an adjacent synthetic argument directly for an immutable read, a constant with no physical copy, or a confined field ref whose observation needs no computation. Preserve the declaration when any backing, selector, conversion, cleanup, materialization or retained identity relies on it. */
export function directInput(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 | null {
    design();
}

/** [lld] Deliver an observed argument to the selected formal. For an unsaved read between two sums, form the descriptor from the original tagged operand before any change of arm set. Supply the whole descriptor to a sum, project a single member for its own type, and materialize an independent read only where required. Omit the extra snapshot of an unsaved copied place for a read with Use.sourceUnchanged. Preserve any prior save, conversion and cleanup. */
/** [lld] For a read-only formal pass the observed value directly when sourceUnchanged is supplied, including a constant or plain field. Otherwise, to substitute an alias require an immediately preceding synthetic declaration and exclude explicit copies, selectors, conversions, captures, backing, escaping loans and duties. */
export function inputPlace(frame: mut<Frame>, source: Source, use: Use, type: TypeId, value: uint32): uint32 {
    design();
}

/** [lld] Preserve the actual place for Lend and SelectOnly. A tag test uses the original union. Only a typed loan destination requires a descriptor. Apply CopyValue or MoveValue once. Distinguish a narrowed payload from a whole union. Read a narrowed union loan with the arm-specific typed read. Only a complete tagged result uses its union type’s Read method. */
export function observe(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Put a required observation or stable coordinate into the named binding. Use the destination binding's physical representation. A saved read of a complete union keeps its typed location. A mixed destination must keep its descriptor even when an individual operand has a typed address. A value home for a union receives the selected member or union before later arguments run, even when the consumer borrows it. A managed loan saved for lending retains its descriptor by value. A suspended save of a byref location also uses retainLocal. Keep the location for a mutable source. An unchanged readonly collection descriptor can itself be saved by value when the original address is not required. Never bind a ref to the descriptor as though it were the referent. When a call creates an owner whose whole place is lent, keep that owner in the named home if it has a physical or semantic end, even without a second observation save. No managed byref survives a pause. Stabilize a named owning root before saving a suspended or captured loan. A whole slot with a descriptor is already stable. A copied observation belongs to its own cell. A borrowed Slice or UnionLoan stays a descriptor at a saved handoff. Narrowing a Slice to a span here would lose its backing before a field store. Forward an existing Loan directly, without another address getter. Before a pending getter projects a field of a normal local, retain its selected binding root with stableHome. A ref local cannot be the root of a getter. A saved loan marked storedLoan must keep a stable descriptor before a later projection. Use the selected whole backing of the operand without walking intermediate loans. Evaluate a call once before reusing that backing. When Use.save is null, write a direct operand unless the C# representation independently requires a home. The shared compiler owns single-use and ordering evidence. Use retainedLoan for the saved byref, including a base used to supply a borrowed interface. A loan result whose support proves lifetime alone keeps its actual descriptor. Never invoke the call again or substitute the supporting owner. Recognize a lexical local from the Read binding. A native slot cannot index the function table. */
/** [lld] A saved address takes the ordinaryLoan expression and its matching local type. Keep the raw cell private to the physical field. A call-local native range keeps its selected span slot. The provider can return that span directly or lend it from a managed range when another use needs backing. */
/** [lld] An immutable absent aggregate can represent its own read save when it has no owner duty, address, backing or stored lifetime. The producer has already run. */
/** [lld] A synthetic observation of literal absence needs no address or storage when it only supplies the zero case of either a tagged or a native nullable value. Do not change declaration, cleanup, effect or support homes. */
export function save(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Read the root and every supplied component, preserving its native type and ref identity. */
export function location(frame: mut<Frame>, source: Source, place: Location): uint32 {
    design();
}

/** [lld] Permit a whole-union ref conditional only when both evaluated places have the selected union layout and neither is a stored descriptor. */
export function sameLayout(frame: Frame, first: uint32, second: uint32): boolean {
    design();
}

/** [lld] A saved read may use a CLR reference only for an addressed input, selected projection or byref result. Use the same classification for conditional places and saves. */
/** [lld] A field or union arm converted at a CLR loading boundary and any subprojection of its value are not native reference initializers. Consult the selected owner for a direct arm even if the expression has no location path. */
export function convertedPlace(source: Source, use: Use): boolean {
    design();
}

/** [lld] Require a source loan or selection and exclude converted places. A call needs a non-owning result that layout does not carry by value. A lowered conditional must itself return by reference. Apply this rule to local declarations, saves and each selected arm. */
export function addressable(frame: Frame, source: Source, use: Use, value: uint32): boolean {
    design();
}

/** [lld]
 * C# has no lambda over a member of a struct, or over an input that is a reference. A loan that such a holder stores
 * leaves the holder first, and the lambda takes the copy. A place inside the holder itself is not changed here.
 */
export function outsideHolder(frame: mut<Frame>, source: Source, place: Location, value: uint32): uint32 {
    design();
}

/** [lld] A constructor of a struct that lends the value it builds gets factoryHome. Return the loan of the whole value if the operand is the receiver itself, otherwise null. A constructor that is a factory for another reason keeps its ordinary local. */
function builtHome(frame: mut<Frame>, place: Location, value: uint32): uint32 | null {
    design();
}

/** [lld] Record a named field whose location is used: it is lent, a loan of it is stored, or a part of it changes. A property-only attribute on such a field is refused. */
export function requireLocation(frame: mut<Frame>, source: Source, use: Use): void {
    design();
}

/** [lld] Retain the selected binding behind a whole loan, a certified reborrow or a direct place. Keep the original priority when selecting its stable home. */
function stabilizeRoot(frame: mut<Frame>, use: Use): void {
    design();
}

/** [lld] Use the existing loan or the selected backing for an already evaluated operand. Stabilize its owning slot when necessary. Snapshot only an independent value. For a stored read from a coalescing choice with a temporary value on the left, snapshot the selected result. A reference conditional over two genuine places retains the selected backing. The access to a cell or a block gives a reference and no place. Project it again at each use of the loan, because a copy would lose every later change. Never recreate a loan from lifetime evidence alone. */
/** [lld] When a saved reference already carries the whole loan, forward that home rather than reselecting its supporting owner. Preserve independent copies and projections. */
/** [lld] A retained read of a named whole constant lends its declared cell. Preserve the original value expression for ordinary reads and independent copies. */
export function storedLocation(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Only the literal absence supplying an anonymous temporary without identity, a conditional lifetime, support or backing may be represented directly. A mutable declaration qualifies only for the singleton type. */
export function absentInput(source: Source, use: Use, saved: BindingRef, declaration: boolean): boolean {
    design();
}

/** [lld] Resolve the selected binding to its home or singleton, and constants to the declared module value. The caller consumes acquisition, observation and handoff in order. */
export function readPlace(frame: mut<Frame>, source: Source, node: Read): uint32 {
    design();
}
