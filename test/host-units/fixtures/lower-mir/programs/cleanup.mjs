// S-6 (spec/inputs/WALKTHROUGH-PROGRAMS.md): exits through cleanup.
import { T, builders, callee, declareType, def, direct, invoking, library, mapped,
  protocol, selection, signature, step, typedBody } from "../typed.mjs";

const member = (owner, key, type) => {
  const origin = { kind: "declared", declaration: def(`${owner}.${key}`) };
  return { key: { kind: "text", value: key }, origins: [origin], readOrigins: [origin], writeOrigins: [], kind: "property",
    read: type, write: type, optional: false, readonly: true };
};
const FAILURE = declareType("failure", { kind: "shape", members: [member("Failure", "code", T.int32)], indexes: [], calls: [], constructs: [] });
const RES = declareType("res", { kind: "shape", members: [member("Res", "log", T.int32Array)], indexes: [], calls: [], constructs: [] });
const SIG_FAILURE = signature("Failure.constructor", [["code", T.int32]], FAILURE, null, "construct");
const SIG_RES = signature("Res.constructor", [["log", T.int32Array]], RES, null, "construct");
const SIG_DISPOSE = signature("Res.dispose", [], T.void, RES);
const SIG_S6 = signature("s6", [["log", T.int32Array], ["fail", T.bool]], T.int32);

const newFailure = (b, label, argument, argumentLabel) => ({ $: label, ...b.construct(b.global("Failure", "Failure", T.unknown),
  [{ $: argumentLabel, ...argument }], FAILURE, at => ({ callee: callee("Failure.constructor", SIG_FAILURE, [mapped(0, 0)], FAILURE), receiver: null,
    arguments: [{ kind: "provided", parameter: 0, expression: at(argumentLabel) }] })) });

// S-6
//   class Res { constructor(readonly log: int32[]) {} [Symbol.dispose](): void { this.log.push(1); } }
//   export function s6(log: int32[], fail: boolean): int32 {
//     try { using r = new Res(log); if (fail) throw new Failure(0); return log.length; } catch { return log.length; }
//   }
export function s6() {
  const b = builders("s6");
  const length = label => ({ $: label, ...b.property(b.id("log", 0, T.int32Array), "length", b.read(T.int32, selection("length", T.int32, null, direct("by-reference")))) });
  const dispose = protocol("dispose", [step("dispose", library("Res.dispose", [RES], T.void, invoking("unwind", true)),
    callee("Res.dispose", SIG_DISPOSE, [], T.void))], T.void);
  const program = typedBody("s6", { signature: SIG_S6, completion: T.int32,
    locals: [["log", "parameter", T.int32Array], ["fail", "parameter", T.bool], ["r", "binding", RES]],
    params: [[0, "required", T.int32Array], [1, "required", T.bool]],
    root: b.block({ $: "try", ...b.tryStatement(
      b.block(
        b.declare([b.variable(b.declName("r", 2), 2, RES, { $: "new Res(log)", ...b.construct(b.global("Res", "Res", T.unknown),
          [{ $: "log-argument", ...b.id("log", 0, T.int32Array) }], RES, at => ({ callee: callee("Res.constructor", SIG_RES, [mapped(0, 0)], RES), receiver: null,
            arguments: [{ kind: "provided", parameter: 0, expression: at("log-argument") }] })) })],
          { role: "using", asynchronous: false, protocols: [{ kind: "decided", decision: dispose }] }),
        b.ifElse({ $: "fail", ...b.id("fail", 1, T.bool) }, { $: "throw", ...b.throws(newFailure(b, "new Failure(0)", b.num("0", T.int32), "0-argument")) }),
        b.returns(length("log.length#try"))),
      b.catchClause(null, b.block(b.returns(length("log.length#catch")))),
      null) }) });
  return { program, disposeDeclaration: def("Res.dispose") };
}
