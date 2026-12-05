// WT-4 Omission, defaults, supplied absence (spec/inputs/WALKTHROUGH-PROGRAMS.md).
//   let seed: int32 = 7;
//   function next(): int32 { seed = seed + 1; return seed; }
//   export function f(x: int32 | null = next(), y: int32 = x ?? 0): int32 { return (x ?? -1) + y; }
//   export function calls(): int32 { return f() + f(null) + f(undefined) + f(1) + f(1, 2); }
// The two parameter defaults are bodies of their own (section 5 part 1 row 3).
import { SELECTED_BINDINGS, T, bodyId, builders, callee, native, selected, signature, typedBody, typedOperation } from "../typed.mjs";
import { sameInstance } from "../../../../../packages/host/dist/ir-types/index.js";

const ADD = native("+", "int32", [T.int32, T.int32], T.int32);
const X_DEFAULT = bodyId("f.x", "default");
const Y_DEFAULT = bodyId("f.y", "default");
const SIG_NEXT = signature("next", [], T.int32);
const SIG_F = signature("f", [["x", T.optInt32, "default", X_DEFAULT], ["y", T.int32, "default", Y_DEFAULT]], T.int32);
const SIG_X_DEFAULT = signature("f.x", [], T.optInt32);
const SIG_Y_DEFAULT = signature("f.y", [], T.int32);
const coalesce = (b, left, right, type, labels) => ({ $: labels.self, ...b.binary({ $: labels.control, ...left }, "QuestionQuestionToken",
  { $: labels.right, ...right }, at => ({ type, convertedType: type, conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null,
    demand: { kind: "always" }, role: "short-circuit",
    selection: { kind: "coalesce", control: at(labels.control), right: at(labels.right), disposition: "dynamic" } })) });

export function wt4() {
  const b = builders("f");
  const f = typedBody("f", { signature: SIG_F, completion: T.int32,
    locals: [["x", "parameter", T.optInt32], ["y", "parameter", T.int32]],
    params: [[0, "default", T.optInt32, X_DEFAULT], [1, "default", T.int32, Y_DEFAULT]],
    nestedBodies: [X_DEFAULT, Y_DEFAULT],
    root: b.block(b.returns({ $: "(x??-1)+y", ...b.arithmetic(
      b.paren(coalesce(b, b.id("x", 0, T.optInt32), b.num("-1", T.int32), T.int32, { self: "x??-1", control: "x", right: "-1" }), T.int32),
      "PlusToken", b.id("y", 1, T.int32), T.int32, ADD) })) });

  // The default of x: `next()`.
  const dx = builders("f.x", "default");
  const nextCall = dx.call(dx.global("next", "next", T.unknown), [], T.int32,
    () => ({ callee: callee("next", SIG_NEXT, [], T.int32), receiver: null, arguments: [] }));
  const xDefault = typedBody("f.x", { role: "default", signature: SIG_X_DEFAULT, completion: T.optInt32,
    root: { $: "next()", ...nextCall, tsonic: at => {
      const from = { root: { kind: "body", value: dx.nodeRef(at("next()")) }, path: [] };
      const to = { root: { kind: "body", value: dx.nodeRef(0) }, path: [{ kind: "result", signature: SIG_X_DEFAULT }] };
      const embedding = { kind: "conversion", conversion: "absence", proof: { steps: [{ from, to, rule: "absence", premises: [] }], conclusion: 0 }, check: { kind: "none" } };
      return { ...nextCall.tsonic(at), convertedType: T.optInt32, conversion: { kind: "convert", role: "return",
        operation: typedOperation(selected({ kind: "conversion", from: T.int32, to: T.optInt32, embedding }, [T.int32], T.optInt32)) } };
    } } });

  // The default of y: `x ?? 0`; it reads the parameter x of f as a capture.
  const dy = builders("f.y", "default");
  const yDefault = typedBody("f.y", { role: "default", signature: SIG_Y_DEFAULT, completion: T.int32,
    locals: [["x", "capture", T.optInt32, false, { body: bodyId("f"), local: 0 }]],
    captures: [{ local: { body: bodyId("f"), local: 0 }, capture: "captured-location" }],
    root: coalesce(dy, dy.id("x", 0, T.optInt32), dy.num("0", T.int32), T.int32, { self: "x??0", control: "x", right: "0" }) });

  f.tir.params[0].initializer = { kind: "ready-default", root: xDefault.tir.root };
  f.tir.params[1].initializer = { kind: "ready-default", root: yDefault.tir.root };
  const defaults = [xDefault.tir, yDefault.tir];
  f.bodyOf = instance => defaults.find(body => sameInstance(instance, body)) ?? null;

  // The ready data Pipeline supplies for the initializer executions f places (section 7 part 1).
  const internal = [
    { instance: { body: X_DEFAULT, bindings: SELECTED_BINDINGS }, captures: [], signature: SIG_X_DEFAULT },
    { instance: { body: Y_DEFAULT, bindings: SELECTED_BINDINGS }, captures: [{ local: { body: bodyId("f"), local: 0 }, capture: "captured-location" }], signature: SIG_Y_DEFAULT },
  ];

  return { f, xDefault, yDefault, internal, X_DEFAULT, Y_DEFAULT };
}
