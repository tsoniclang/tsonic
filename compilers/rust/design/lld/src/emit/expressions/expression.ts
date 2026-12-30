/** [lld]
 * Owns: Typed expression recursion and the consumption of each operand at its use.
 * Excludes: Inferring effect order, rights or backing. A function value never enters the referenced body.
 */

import { type Literal } from "@core/bodies/expressions";
import { type Read } from "@core/bodies/expressions";
import { type Projection } from "@core/bodies/expressions";
import { type TypeTest } from "@core/bodies/expressions";
import { type Cast } from "@core/bodies/expressions";
import { type Scalar } from "@core/bodies/expressions";
import { type Negate } from "@core/bodies/expressions";
import { type Compare } from "@core/bodies/expressions";
import { type Prefix } from "@core/bodies/expressions";
import { type Conditional } from "@core/bodies/expressions";
import { type ShortCircuit } from "@core/bodies/expressions";
import { type Coalesce } from "@core/bodies/expressions";
import { type Construct } from "@core/bodies/expressions";
import { type Fill } from "@core/bodies/expressions";
import { type Interpolate } from "@core/bodies/expressions";
import { type FunctionValue } from "@core/bodies/expressions";
import { type Call } from "@core/bodies/expressions";
import { type Start } from "@core/bodies/expressions";
import { type Wait } from "@core/bodies/expressions";
import { type ExpressionRef } from "@core/bodies/structure";
import { type Invocation } from "@program/targets/control/bodies";
import { type Suspension } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { Arm } from "@core/bodies/statements";
import { type Source } from "../frame/source.js";
import { type mut, type uint32 } from "@platform/core";
import { type Use } from "@program/targets/control/events";
import { Point } from "@core/bodies/structure";
import type { ExpressionId, Frame } from "../frame/frame.js";

/** [lld] A required operand must produce a Rust expression, including unit. */
export function operand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    design();
}
/** [lld] Visit this child at its source position. Apply observe, save, selectors, support, activation, decision and handoff as given. The consumer completes its own installation point once. A void or stopped child has no native value. */
export function writeUse(frame: mut<Frame>, page: Source, use: Use, owner: Point | null): ExpressionId | null {
    design();
}

/** [lld] Apply the published observation and handoff to a child once, including a future consumed directly by Wait. Evaluate an unsaved value before any distinct handoff work. Defer a matching owner to its consumer. A never child stops at its own expression. */
function finishUse(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    child: ExpressionId | null,
    owner: Point | null,
): ExpressionId | null {
    design();
}

/** [lld] Use Rust comparison borrowing for a plain unsaved copy. A required saved observation still holds a separate value. */
function comparisonOperand(frame: mut<Frame>, page: Source, use: Use): ExpressionId {
    design();
}

/** [lld] Read body.expression(use.expression) and dispatch its selected kind, carrying the exact type, site and events. Never visit another operand to predict placement. */
export function writeExpression(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    design();
}

/** [lld] Emit the selected form. Each operation records only its own signals at commitment. */
function dispatch(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    design();
}

/** [lld] Use the selected constant id and expression type for exact bits, text or a module accessor. */
function writeLiteral(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Literal): ExpressionId | null {
    design();
}

/** [lld] Name the selected binding or module constant and consume its exact acquire point if present. The incoming use supplies the access and time of the read. */
function writeRead(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Read): ExpressionId | null {
    design();
}

/** [lld] Visit the base before its chosen field, shared member, arm, through-loan or checked selector. Complete acquire after selection and do not repeat an effectful index. */
function writeProjection(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Projection<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Read the operand once and test the selected closed alternatives against its native tag. */
function writeTypeTest(frame: mut<Frame>, page: Source, id: ExpressionRef, node: TypeTest<Use>): ExpressionId | null {
    design();
}

/** [lld] Use the given conversion or delivery. Preserve its width, fault, origin and actual interface object. */
function writeCast(frame: mut<Frame>, page: Source, use: Use, node: Cast<Use>): ExpressionId | null {
    design();
}

/** [lld] Visit left before the optional right. Render the closed numeric operation with its policy and original failure site. */
function writeScalar(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
    design();
}

/** [lld] Negate the one supplied truth value once. */
function writeNegate(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Negate<Use>): ExpressionId | null {
    design();
}

/** [lld] Preserve the relation and subject domain, including signedness, text and identity. */
function writeCompare(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    design();
}

/** [lld] Emit each required effect in order inside this operand before visiting result. A failed effect skips the remaining children. */
function writePrefix(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    design();
}

/** [lld] Evaluate the first key or nest the next in its miss. Complete nested keys before the supplied joint decision. */
export function writeKeys(frame: mut<Frame>, page: Source, item: Arm<Use>, index: uint32): ExpressionId {
    design();
}

/** [lld] Write the selected operand and installation in the same Rust block. */
function arm(frame: mut<Frame>, page: Source, use: Use, install: Point | null, result: ExpressionRef): ExpressionId {
    design();
}

/** [lld] Write the decisive constant and its installation inside the selected short circuit arm. */
function decisiveArm(frame: mut<Frame>, page: Source, value: boolean, install: Point | null): ExpressionId {
    design();
}

/** [lld] Emit only the selected child on each edge, including its supplied conversion. Join the native value once. */
function writeConditional(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Return the decisive left answer directly. Evaluate the right use and its ends only on the other edge. */
function writeShortCircuit(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Preserve a known present payload. Take a conditional saved owner once. Observe the left once, apply acquire on presence before delivery and evaluate the fallback only on absence. */
function writeCoalesce(frame: mut<Frame>, page: Source, consumer: Use, node: Coalesce<Use>): ExpressionId | null {
    design();
}

/** [lld] Record demand for the fieldwise constructor on this visit. Emit parts in order and seal the receiver only at complete. */
function writeConstruct(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Construct<Use>): ExpressionId | null {
    design();
}

/** [lld] Use the closed array extent and zero of its element type. There are no operands, including for nested arrays. */
function writeFill(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Fill): ExpressionId | null {
    design();
}

/** [lld] Evaluate parts in order. Use the selected scalar formatting and append to an independent native String. */
function writeInterpolate(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Interpolate<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Capture in use order. Use the selected environment, moving owned captures and borrowing only for the supported interval. Reference its separately selected routine. */
function writeFunctionValue(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Evaluate callee, receiver and inputs in that order. Check each child departure, then prepareCall with the containing Expression. Only success reaches handoff and then invoke, each once. If the call itself is the observation of a saved result, store the result before completing it and return no later operand. */
function writeCall(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    node: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    design();
}

/** [lld] Start the task once. At a background handoff transfer its root and route only admission failure through the selected report entry. */
function writeStart(frame: mut<Frame>, page: Source, id: ExpressionRef, node: Start<Use>): ExpressionId | null {
    design();
}

/** [lld] Produce a native future at a direct consuming wait, including observation and handoff. Return null without emitting anything for a task handle. */
export function directFuture(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    design();
}

/** [lld] Take the task once and use the indicated ready or pending edge. Resume at delivery without repeating any prefix. */
function writeWait(
    frame: mut<Frame>,
    page: Source,
    id: ExpressionRef,
    node: Wait<Use, Suspension>,
): ExpressionId | null {
    design();
}
