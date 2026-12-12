import assert from "node:assert/strict";
import { nativeFactsFixture, sameHandleActivation } from "./fixtures/native-facts.mjs";

const issue = (rule, field, index) => ({ rule, site: { field, index }, detail: [{ kind: "text", value: field }] });

export async function nativeFactsCases(suite, product) {
  await suite.test("concatenation proves both selected native string carriers before admitting the result", () => {
    const literal = (base, value) => ({ kind: "literal", base, value: { kind: "string", value } });
    const terms = [{ kind: "string" }, literal(0, "λ"), literal(1, "λ"), literal(1, "."),
      { kind: "primitive", primitive: "int32" }, literal(4, "λ")];
    const table = { terms, signatures: [] };
    const check = operands => product.nativeStringConcatenationOf(table, operands, index => terms[index], () => true);
    assert.equal(check([2, 1]), 0);
    assert.equal(check([1, 1]), 0);
    for (const operands of [[2, 4], [4, 2]]) assert.equal(check(operands), "mixed-native-scalar");
    for (const operands of [[2, 3], [4, 4], [5, 0], [5, 4], [2, 6], [0], [0, 0, 0]]) assert.equal(check(operands), "unavailable");
    const reached = cap => {
      const reads = [];
      let work = 0;
      const admit = units => (work += units) <= cap;
      const pair = [2, 0];
      Object.defineProperty(pair, 1, { get() { reads.push("second"); return 0; } });
      const result = product.nativeStringConcatenationOf(table, pair, index => {
        if (!admit(1)) return null;
        reads.push(index);
        return terms[index];
      }, admit);
      return { reads, result, work };
    };
    const exact = reached(Infinity);
    assert.deepEqual(exact.reads, [2, 1, 0, "second", 0]);
    assert.equal(reached(exact.work).result, 0);
    for (let cap = 0; cap < exact.work; cap += 1) {
      const limited = reached(cap);
      assert.equal(limited.result, "resource-stop");
      assert.deepEqual(limited.reads, exact.reads.slice(0, limited.reads.length));
    }
  });
  await suite.test("integer flow proves whole-domain containment or uses only the selected out-of-range check", () => {
    const term = primitive => ({ kind: "primitive", primitive });
    const stop = {};
    const noConversion = { nativeIntegerWidths: [], get conversions() { return assert.fail("conversion rows not demanded"); } };
    for (const [source, target] of [["int32", "int64"], ["uint32", "int64"], ["uint64", "uint128"]])
      assert.deepEqual(product.nativeIntegerFlowOf(term(source), term(target), noConversion, () => null), { kind: "fits" });
    for (const [source, target] of [["float64", "int32"], ["int32", "bool"], ["int32", "int32"]])
      assert.deepEqual(product.nativeIntegerFlowOf(term(source), term(target), noConversion, () => assert.fail("not a conversion")), { kind: "unavailable" });
    assert.deepEqual(product.nativeIntegerFlowOf(term("native-int"), term("int64"), noConversion, () => null), { kind: "unavailable" });
    for (const [source, target] of [["int64", "int32"], ["uint64", "int64"], ["int8", "uint128"]]) {
      const profile = { nativeIntegerWidths: [], conversions: [] };
      assert.deepEqual(product.nativeIntegerFlowOf(term(source), term(target), profile, () => null), { kind: "lossy" });
      let missingLawWork = 0;
      const missingLawCut = product.nativeIntegerFlowOf(term(source), term(target), noConversion,
        count => (missingLawWork += count) > 2 ? stop : null);
      assert.equal(missingLawCut.kind === "resource-stop" && missingLawCut.stop === stop, true);
      for (const kind of ["wrap", "saturate", "constant", "not-applicable"])
        assert.deepEqual(product.nativeIntegerFlowOf(term(source), term(target),
          { ...profile, conversions: [{ from: source, to: target, outOfRange: { kind } }] }, () => null), { kind: "lossy" });
      for (const failure of ["abort", "unwind"]) {
        for (let cap = 0; cap <= 6; cap += 1) {
          const reads = [];
          const facts = { nativeIntegerWidths: [], get conversions() {
            reads.push("vector");
            return [{ get from() { reads.push("foreign"); return target; }, get to() { return assert.fail("foreign pair"); } },
              { get from() { reads.push("pair"); return source; }, to: target, get outOfRange() { reads.push("law"); return { kind: "fail", failure }; },
                get rounding() { return assert.fail("already integral"); } }];
          } };
          let spent = 0;
          const result = product.nativeIntegerFlowOf(term(source), term(target), facts, count => (spent += count) > cap ? stop : null);
          if (cap < 6) assert.equal(result.kind === "resource-stop" && result.stop === stop, true);
          else assert.deepEqual(result, { kind: "checked", failure });
          assert.deepEqual(reads, ["vector", "foreign", "pair", "law"].slice(0, Math.max(0, cap - 2)));
        }
      }
    }
  });
  await suite.test("a portable integer destination admits known domains without acquiring exact width", () => {
    const term = primitive => ({ kind: "primitive", primitive });
    const stop = {};
    for (let cap = 0; cap <= 5; cap += 1) {
      const reads = [];
      const nativeIntegerWidths = [
        { get carrier() { reads.push("other"); return "native-uint"; }, get bits() { return assert.fail("other carrier"); } },
        { get carrier() { reads.push("target"); return "native-int"; },
          bits: { get minimum() { reads.push("minimum"); return 32; } } },
      ];
      const facts = { nativeIntegerWidths, get conversions() { return assert.fail("no selected range law"); } };
      let work = 0;
      const result = product.nativeIntegerFlowOf(term("int32"), term("native-int"), facts,
        count => (work += count) > cap ? stop : null);
      if (cap === 5) assert.deepEqual(result, { kind: "fits" });
      else assert.equal(result.kind === "resource-stop" && result.stop === stop, true);
      assert.deepEqual(reads, ["other", "target", "minimum"].slice(0, Math.max(0, cap - 2)));
      if (cap !== 5) continue;
      assert.deepEqual(product.nativeIntegerFlowOf(term("int64"), term("native-int"), facts, () => null), { kind: "unavailable" });
      assert.deepEqual(product.nativeIntegerFlowOf(term("native-int"), term("int64"), facts, () => null), { kind: "unavailable" });
      assert.deepEqual(product.nativeIntegerGeometryOf("native-int", facts, () => true),
        { kind: "missing-native-width", carrier: "native-int" });
    }
    for (const [bits, kind] of [[32, "lossy"], [64, "fits"]]) {
      const facts = { nativeIntegerWidths: [{ carrier: "native-int", bits }], conversions: [] };
      assert.deepEqual(product.nativeIntegerFlowOf(term("int64"), term("native-int"), facts, () => null), { kind });
    }
    const signedness = { nativeIntegerWidths: [
      { carrier: "native-int", bits: { minimum: 32 } }, { carrier: "native-uint", bits: { minimum: 32 } },
    ], get conversions() { return assert.fail("portable signedness loss cannot select a width-dependent conversion"); } };
    for (const [source, target] of [["int32", "native-uint"], ["native-int", "uint32"], ["native-int", "native-uint"]]) {
      let exact = 0;
      assert.deepEqual(product.nativeIntegerFlowOf(term(source), term(target), signedness, count => { exact += count; return null; }),
        { kind: "lossy" });
      for (let cap = 0; cap < exact; ++cap) {
        let work = 0;
        assert.deepEqual(product.nativeIntegerFlowOf(term(source), term(target), signedness, count => (work += count) > cap ? stop : null),
          { kind: "resource-stop", stop });
      }
    }
  });
  await suite.test("binary floating membership is exact and does not include another numeric representation", () => {
    for (const carrier of ["float16", "float32", "float64"])
      assert.equal(product.isNativeBinaryFloatPrimitive(carrier), true, carrier);
    for (const carrier of ["bool", "char", "decimal", "bigint", "native-int", "native-uint",
      "int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64", "int128", "uint128"])
      assert.equal(product.isNativeBinaryFloatPrimitive(carrier), false, carrier);
  });

  await suite.test("mixed integer comparison pays each reached platform width before the actual row", () => {
    const source = { kind: "primitive", type: 0, primitive: "native-int" };
    const target = { kind: "primitive", type: 1, primitive: "native-uint" };
    for (let limit = 0; limit <= 5; limit += 1) {
      const reads = [];
      const nativeIntegerWidths = new Proxy([{ carrier: "native-int", bits: 41 }, { carrier: "native-uint", bits: 79 }], {
        get(rows, name, receiver) {
          if (name === "0" || name === "1") reads.push(name);
          return Reflect.get(rows, name, receiver);
        },
      });
      let used = 0;
      const result = product.nativeMixedIntegerComparisonOf(source, target, { nativeIntegerWidths }, work => (used += work) <= limit);
      assert.deepEqual(result, limit === 5 ? { kind: "selected", left: "native-int", right: "native-uint" } : { kind: "resource-stop" });
      assert.deepEqual(reads, ["0", "0", "1"].filter((_, index) => [2, 4, 5][index] <= limit));
    }
    const noWidth = { nativeIntegerWidths: [] };
    assert.deepEqual(product.nativeMixedIntegerComparisonOf(source, target, noWidth, () => true), { kind: "unavailable" });
    for (const other of [source, { ...target, primitive: "float64" }, { kind: "needs-selected-association", type: 1 }])
      assert.deepEqual(product.nativeMixedIntegerComparisonOf(source, other, noWidth, () => assert.fail("no integer pair")), { kind: "unavailable" });
  });

  await suite.test("selected integer geometry owns exact fixed and supplied native widths without a target-geometry guess", () => {
    const facts = nativeFactsFixture();
    facts.nativeIntegerWidths = [{ carrier: "native-int", bits: 41 }, { carrier: "native-uint", bits: 97 }];
    const cases = [
      ["int8", 8, true, -128n, 127n], ["uint8", 8, false, 0n, 255n],
      ["int16", 16, true, -32768n, 32767n], ["uint16", 16, false, 0n, 65535n],
      ["int32", 32, true, -2147483648n, 2147483647n], ["uint32", 32, false, 0n, 4294967295n],
      ["int64", 64, true, -9223372036854775808n, 9223372036854775807n],
      ["uint64", 64, false, 0n, 18446744073709551615n],
      ["int128", 128, true, -170141183460469231731687303715884105728n, 170141183460469231731687303715884105727n],
      ["uint128", 128, false, 0n, 340282366920938463463374607431768211455n],
      ["native-int", 41, true, -(1n << 40n), (1n << 40n) - 1n],
      ["native-uint", 97, false, 0n, (1n << 97n) - 1n],
    ];
    for (const [primitive, bits, signed, minimum, maximum] of cases) {
      const admissions = [];
      const actual = product.nativeIntegerGeometryOf(primitive, facts, (work, storage) => { admissions.push([work, storage]); return true; });
      assert.deepEqual(actual, { kind: "integer", bits, signed, minimum, maximum });
      const reads = primitive === "native-int" ? 1 : primitive === "native-uint" ? 2 : 0;
      assert.deepEqual(admissions, [[1, 0], ...Array.from({ length: reads }, () => [1, 0]),
        [bits, bits], [bits, bits], [bits, bits], [1, 0]],
      "one dispatch, actual native row reads, three width-dependent arithmetic/storage admissions, one result");
    }
    for (const primitive of ["bool", "char", "float16", "float32", "float64", "decimal"])
      assert.deepEqual(product.nativeIntegerGeometryOf(primitive, null, () => true), { kind: "not-integer" });
    for (const primitive of ["native-int", "native-uint"]) {
      assert.deepEqual(product.nativeIntegerGeometryOf(primitive, { ...facts, nativeIntegerWidths: [] }, () => true),
        { kind: "missing-native-width", carrier: primitive });
      for (const bits of [1, 9, 137]) {
        const actual = product.nativeIntegerGeometryOf(primitive, { ...facts, nativeIntegerWidths: [{ carrier: primitive, bits }] }, () => true);
        assert.equal(actual.bits, bits);
        assert.equal(actual.minimum, primitive === "native-int" ? -(1n << BigInt(bits - 1)) : 0n);
        assert.equal(actual.maximum, (1n << BigInt(bits - (primitive === "native-int" ? 1 : 0))) - 1n);
      }
      for (const bits of [-0, -1, 0, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
        assert.throws(() => product.nativeIntegerGeometryOf(primitive, { ...facts, nativeIntegerWidths: [{ carrier: primitive, bits }] }, () => true), TypeError);
    }
    assert.throws(() => product.nativeIntegerGeometryOf("int256", facts, () => true), TypeError);
    assert.throws(() => product.nativeIntegerGeometryOf("native-int", { ...facts, nativeIntegerWidths: new Array(1) }, () => true), TypeError);
  });

  await suite.test("integer geometry admits width-dependent work before arithmetic and retains the caller's first stop", () => {
    const facts = nativeFactsFixture();
    facts.nativeIntegerWidths = [{ carrier: "native-int", bits: 9 }, { carrier: "native-uint", bits: 17 }];
    const environment = (maximumWork, maximumBits) => {
      const original = { kind: "refused", maximumWork, maximumBits };
      const state = { work: 0, stop: null, requests: [] };
      const admit = (work, bits) => {
        if (state.stop !== null) return false;
        state.requests.push([work, bits]);
        if (work > maximumWork - state.work || bits > maximumBits) { state.stop = original; return false; }
        state.work += work;
        return true;
      };
      return { original, state, admit };
    };
    for (const [primitive, bits, reads] of [["int8", 8, 0], ["uint16", 16, 0], ["native-int", 9, 1], ["native-uint", 17, 2]]) {
      const need = 2 + reads + bits * 3;
      const exact = environment(need, bits);
      assert.equal(product.nativeIntegerGeometryOf(primitive, facts, exact.admit).kind, "integer");
      assert.equal(exact.state.work, need);
      for (let maximum = 0; maximum < need; maximum += 1) {
        const current = environment(maximum, bits);
        assert.deepEqual(product.nativeIntegerGeometryOf(primitive, facts, current.admit), { kind: "resource-stop" });
        assert.equal(current.state.stop, current.original);
        const before = structuredClone(current.state);
        assert.deepEqual(product.nativeIntegerGeometryOf(null, null, current.admit), { kind: "resource-stop" });
        assert.deepEqual(current.state, before, "a stopped invocation reads no later selected row or arithmetic input");
      }
      for (let maximum = 0; maximum < bits; maximum += 1) {
        const current = environment(need, maximum);
        assert.deepEqual(product.nativeIntegerGeometryOf(primitive, facts, current.admit), { kind: "resource-stop" });
        assert.equal(current.state.stop, current.original);
        assert.equal(current.state.requests.at(-1)[1], bits, "the first width-dependent allocation was refused before the shift");
      }
    }
    const huge = { ...facts, nativeIntegerWidths: [{ carrier: "native-int", bits: Number.MAX_SAFE_INTEGER }] };
    const bounded = environment(1000, 128);
    assert.deepEqual(product.nativeIntegerGeometryOf("native-int", huge, bounded.admit), { kind: "resource-stop" },
      "no attempted enormous BigInt shift before its genuine work/storage admission");
    const shared = environment(27, 8);
    assert.equal(product.nativeIntegerGeometryOf("int8", facts, shared.admit).kind, "integer");
    assert.equal(product.nativeIntegerGeometryOf("int8", facts, shared.admit).kind, "resource-stop");
    assert.equal(shared.state.stop, shared.original, "subsequent selections share the same remaining account rather than a fresh allowance");
  });

  await suite.test("native carrier reads the actual primitive or literal-base relation through one charged ready reader", () => {
    const literal = base => ({ kind: "literal", value: { kind: "number", value: { numerator: 1n, denominator: 1n, negativeZero: false } }, base });
    const table = { terms: [{ kind: "primitive", primitive: "float32" }, literal(0), literal(1), { kind: "string" }, literal(3)], signatures: [] };
    const run = (type, maximum) => {
      const reads = [];
      let charged = 0;
      let attempts = 0;
      const result = product.nativeCarrierOf(table, type, selected => {
        attempts += 1;
        if (charged === maximum) return null;
        charged += 1;
        reads.push(selected);
        return table.terms[selected];
      });
      return { result, reads, charged, attempts };
    };
    assert.deepEqual(run(2, 3), { result: { kind: "primitive", type: 0, primitive: "float32" }, reads: [2, 1, 0], charged: 3, attempts: 3 });
    assert.deepEqual(run(2, 2), { result: { kind: "resource-stop" }, reads: [2, 1], charged: 2, attempts: 3 });
    assert.deepEqual(run(2, 0), { result: { kind: "resource-stop" }, reads: [], charged: 0, attempts: 1 });
    assert.deepEqual(run(4, 2), { result: { kind: "needs-selected-association", type: 3 }, reads: [4, 3], charged: 2, attempts: 2 });
    assert.deepEqual(run(3, 1), { result: { kind: "needs-selected-association", type: 3 }, reads: [3], charged: 1, attempts: 1 });
    let sharedReads = 0;
    let stopped = false;
    const sharedReader = type => {
      if (stopped) return null;
      if (sharedReads === 1) { stopped = true; return null; }
      sharedReads += 1;
      return table.terms[type];
    };
    assert.deepEqual(product.nativeCarrierOf(table, 2, sharedReader), { kind: "resource-stop" });
    assert.deepEqual(product.nativeCarrierOf(table, 0, sharedReader), { kind: "resource-stop" });
    assert.equal(sharedReads, 1, "reusing the caller's refused account performs no later table lookup");
    for (const primitive of ["bool", "char", "int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64",
      "int128", "uint128", "native-int", "native-uint", "float16", "float32", "float64", "decimal"]) {
      const selected = { terms: [{ kind: "primitive", primitive }], signatures: [] };
      assert.deepEqual(product.nativeCarrierOf(selected, 0, type => selected.terms[type]), { kind: "primitive", type: 0, primitive });
    }
    const many = { terms: [{ kind: "primitive", primitive: "int128" }], signatures: [] };
    for (let index = 1; index < 100_000; index += 1) many.terms.push(literal(index - 1));
    let reads = 0;
    assert.deepEqual(product.nativeCarrierOf(many, many.terms.length - 1, type => { reads += 1; return many.terms[type]; }),
      { kind: "primitive", type: 0, primitive: "int128" });
    assert.equal(reads, many.terms.length, "one charged read per actual row without native stack growth");
    for (const selected of [{ terms: [literal(0)], signatures: [] }, { terms: [literal(1), literal(0)], signatures: [] }]) {
      let count = 0;
      assert.throws(() => product.nativeCarrierOf(selected, 0, type => { count += 1; return selected.terms[type]; }),
        error => error instanceof TypeError && error.message === "A native carrier literal-base relation must be acyclic");
      assert.equal(count, selected.terms.length, "the actual finite domain bounds successful reads");
      assert.deepEqual(product.nativeCarrierOf(selected, 0, () => null), { kind: "resource-stop" }, "earned refusal precedes an unread cycle");
    }
    for (const type of [-1, -0, 0.5, NaN, Infinity, 5]) assert.throws(() => product.nativeCarrierOf(table, type, () => {
      throw new Error("Invalid ready-domain input must not read a row");
    }), error => error instanceof TypeError && error.message === "A native carrier requires its actual ready type domain");
    assert.throws(() => product.nativeCarrierOf({ terms: [literal(7)], signatures: [] }, 0, () => literal(7)),
      error => error instanceof TypeError && error.message === "A native carrier requires its actual ready type domain");
    assert.throws(() => product.nativeCarrierOf(table, 0, () => undefined),
      error => error instanceof TypeError && error.message === "A native carrier requires a complete ready type row");
  });
  await suite.test("supplied contract facts retain independent laws and actual geometry without width inference", () => {
    const facts = nativeFactsFixture();
    facts.geometry.layouts.push({ declaration: { providerId: "provider", providerVersion: "1", providerModuleId: "native",
      moduleSpecifier: "layout", exportId: "abi" }, layout: { fingerprint: "abi-32", byteOrder: "big", addressWidth: 32 } });
    assert.deepEqual(product.verifyNativeFacts(facts), []);
    assert.equal(facts.nativeIntegerWidths[0].bits, 128);
    assert.equal(facts.geometry.layouts[0].layout.addressWidth, 32);
    const declaration = facts.geometry.layouts[0].declaration;
    for (const field of Object.keys(declaration)) assert.notEqual(product.platformDeclarationKey({ ...declaration, [field]: "other" }), product.platformDeclarationKey(declaration), field);
  });

  await suite.test("native facts admit independently selected scalar, table and exact native-width values", () => {
    const original = nativeFactsFixture();
    const alternatives = { arrayIndexFailure: "abort", tupleIndexFailure: "unwind", fixedArrayIndexFailure: "abort",
      stringIndexFailure: "unwind", absentAccessFailure: "abort", typeTestFailure: "unwind", allocationFailure: "abort",
      handleActivation: sameHandleActivation("at-creation"), destinationCheck: "after-value", byPlaceArgumentCheck: "before-later-arguments",
      cleanupFailure: "preserve-pending", derivedFieldInitialization: "before-base", constructionIdentity: "unavailable" };
    for (const [field, value] of Object.entries(alternatives)) {
      const changed = { ...original, [field]: value };
      assert.deepEqual(product.verifyNativeFacts(changed), []);
    }
    const changes = {
      carrierHolding: row => { row.holding = row.holding === "by-reference" ? "in-place" : "by-reference"; },
      arrayExtents: row => { row.result = "int32"; },
      nativeIntegerWidths: row => { row.bits = 64; },
      floatingFormats: row => { row.nanPayloadObservable = false; },
      integerOverflow: row => { row.result = "int128"; },
      integerDivision: row => { row.sign = "divisor"; },
      invalidShiftCount: row => { row.law.mask = 127n; },
      conversions: row => { row.positiveInfinity.value += 1n; },
    };
    for (const [field, change] of Object.entries(changes)) {
      const changed = structuredClone(original);
      change(changed[field][0]);
      assert.deepEqual(product.verifyNativeFacts(changed), []);
    }
  });

  await suite.test("suspension activation is required independently for each checked family", () => {
    const original = nativeFactsFixture();
    const selection = { async: "at-creation", generator: "when-first-driven", "async-generator": "when-first-driven" };
    assert.deepEqual(product.verifyNativeFacts({ ...original, handleActivation: selection }), []);
    const families = Object.keys(selection);
    const findings = value => product.verifyNativeFacts({ ...original, handleActivation: value }).map(row => row.site.field);
    for (const invalid of ["when-first-driven", undefined, null, []])
      assert.deepEqual(findings(invalid), ["handleActivation"]);
    for (const family of families) {
      const { [family]: removed, ...remaining } = selection;
      assert.equal(removed, selection[family]);
      assert.deepEqual(findings(remaining), ["handleActivation." + family]);
      assert.deepEqual(findings({ ...selection, [family]: "on-resume" }), ["handleActivation." + family]);
    }
  });

  await suite.test("declared structural member storage distinguishes addressable fields from native properties", () => {
    const original = nativeFactsFixture();
    const { declaredStructuralMember, ...missing } = original;
    assert.equal(declaredStructuralMember, "field");
    assert.deepEqual(product.verifyNativeFacts(original), []);
    assert.deepEqual(product.verifyNativeFacts({ ...original, declaredStructuralMember: "property" }), []);
    for (const malformed of [missing, { ...original, declaredStructuralMember: "dynamic" }])
      assert.deepEqual(product.verifyNativeFacts(malformed), [issue("native-fact-value", "declaredStructuralMember", null)]);
  });

  await suite.test("array iteration policy is a required closed selection", () => {
    const original = nativeFactsFixture();
    const { arrayIteration, ...missing } = original;
    assert.equal(arrayIteration, "checked");
    assert.deepEqual(product.verifyNativeFacts(original), []);
    assert.deepEqual(product.verifyNativeFacts({ ...original, arrayIteration: "indexed" }), []);
    for (const malformed of [missing, { ...original, arrayIteration: "iterator" }])
      assert.deepEqual(product.verifyNativeFacts(malformed), [issue("native-fact-value", "arrayIteration", null)]);
  });

  await suite.test("native string iteration is an independent required closed selection", () => {
    const original = nativeFactsFixture();
    const { stringIteration, ...missing } = original;
    assert.equal(stringIteration, "checked");
    for (const arrayIteration of ["checked", "indexed"])
      assert.deepEqual(product.verifyNativeFacts({ ...original, arrayIteration, stringIteration: "utf16-code-points" }), []);
    for (const malformed of [missing, { ...original, stringIteration: "code-unit-index" }])
      assert.deepEqual(product.verifyNativeFacts(malformed), [issue("native-fact-value", "stringIteration", null)]);
  });

  await suite.test("array construction is selected independently of storage, extent and allocation", () => {
    const original = nativeFactsFixture();
    const grant = { kind: "exact-length", extentFailure: "unwind", rangeCopy: "contiguous" };
    const selected = { ...original, arrayConstruction: grant };
    assert.deepEqual(product.verifyNativeFacts(selected), []);
    for (const opposite of [
      { ...selected, arrayConstruction: { ...grant, extentFailure: "abort" } },
      { ...selected, allocationFailure: "abort" },
      { ...selected, carrierHolding: nativeFactsFixture({ arrayHolding: "in-place" }).carrierHolding },
      { ...selected, arrayExtents: nativeFactsFixture({ arrayExtent: "int32" }).arrayExtents },
    ]) {
      assert.deepEqual(product.verifyNativeFacts(opposite), []);
    }
    const { arrayConstruction, ...missing } = selected;
    void arrayConstruction;
    for (const malformed of [missing, ...[
      { ...grant, kind: "growth" },
      { ...grant, extentFailure: "wrap" },
      { ...grant, rangeCopy: "element-conversion" },
    ].map(arrayConstruction => ({ ...selected, arrayConstruction }))])
      assert.deepEqual(product.verifyNativeFacts(malformed), [issue("native-fact-value", "arrayConstruction", null)]);
  });

  await suite.test("native extent laws are ordered and independent of holding and index failure", () => {
    const facts = nativeFactsFixture({ arrayHolding: "in-place", arrayExtent: "int32", fixedArrayExtent: "uint64" });
    const rows = facts.arrayExtents;
    assert.deepEqual(product.verifyNativeFacts(facts), []);
    assert.equal(product.nativeArrayExtentOf(rows, "array"), "int32");
    assert.equal(product.nativeArrayExtentOf(rows, "fixed-array"), "uint64");
    assert.equal(product.nativeArrayExtentOf([rows[0]], "fixed-array"), null);
    assert.equal(product.nativeArrayExtentOf(null, "array"), null);
    assert.equal(product.nativeArrayExtentOf([rows[0], rows[1], rows[0]], "array"), null);
    assert.equal(product.nativeArrayExtentOf([rows[0], rows[0]], "array"), null);
    assert.equal(product.nativeArrayExtentOf([{ carrier: "array", result: "float64" }], "array"), null);
    for (const [arrayExtents, rule] of [
      [[rows[1], rows[0]], "native-fact-order"],
      [[rows[0], rows[0]], "native-fact-unique"],
      [[{ carrier: "array", result: "float64" }], "native-fact-value"],
      [[{ carrier: "unknown", result: "int64" }], "native-fact-value"],
    ]) {
      assert.deepEqual(product.verifyNativeFacts({ ...facts, arrayExtents }).map(finding => [finding.rule, finding.site.field]),
        [[rule, "arrayExtents"]]);
    }
  });

  await suite.test("every admitted primitive, integer family and closed law is checked as supplied data", () => {
    for (const carrier of ["bool", "char", "int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64",
      "int128", "uint128", "native-int", "native-uint", "float16", "float32", "float64", "decimal"]) {
      const facts = nativeFactsFixture(); facts.carrierHolding = [{ carrier, holding: "in-place" }];
      assert.deepEqual(product.verifyNativeFacts(facts), []);
    }
    for (const operation of ["add", "subtract", "multiply", "negate", "increment", "decrement", "left-shift"]) {
      for (const law of ["wrap", "unwind", "abort"]) {
        const facts = nativeFactsFixture(); facts.integerOverflow[0] = { carrier: "uint128", operation, result: "uint128", law };
        facts.integerDivision = [{ ...facts.integerDivision[1], carrier: "native-int", signedOverflow: law }];
        assert.deepEqual(product.verifyNativeFacts(facts), []);
      }
    }
    for (const carrier of ["int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64", "int128", "uint128", "native-int", "native-uint"]) {
      const signed = carrier.includes("int") && !carrier.includes("uint");
      const facts = nativeFactsFixture();
      facts.integerDivision = facts.integerDivision.map(row => ({ ...row, carrier, signedOverflow: signed ? row.signedOverflow : null }));
      assert.deepEqual(product.verifyNativeFacts(facts), []);
    }
    for (const rounding of ["toward-zero", "floor", "ceiling", "nearest-even", "nearest-away"]) {
      const facts = nativeFactsFixture(); facts.integerDivision[1].rounding = rounding;
      facts.conversions[0].rounding = rounding;
      assert.deepEqual(product.verifyNativeFacts(facts), []);
    }
    for (const sign of ["dividend", "divisor", "nonnegative"]) {
      const facts = nativeFactsFixture(); facts.integerDivision[0].sign = sign;
      assert.deepEqual(product.verifyNativeFacts(facts), []);
    }
    for (const signedOverflow of ["zero", "abort", "unwind"]) {
      const facts = nativeFactsFixture(); facts.integerDivision[0].signedOverflow = signedOverflow;
      assert.deepEqual(product.verifyNativeFacts(facts), []);
    }
    for (const result of [{ kind: "wrap" }, { kind: "saturate" }, { kind: "constant", value: 9007199254740993n }, { kind: "fail", failure: "unwind" }]) {
      const facts = nativeFactsFixture(); facts.conversions[0].outOfRange = result;
      facts.invalidShiftCount[0].law = { kind: "fail", failure: "abort" };
      assert.deepEqual(product.verifyNativeFacts(facts), []);
    }
    const identity = nativeFactsFixture();
    identity.conversions = [{ from: "int64", to: "int64", rounding: "toward-zero",
      outOfRange: { kind: "not-applicable" }, notANumber: { kind: "not-applicable" },
      positiveInfinity: { kind: "not-applicable" }, negativeInfinity: { kind: "not-applicable" } }];
    assert.deepEqual(product.verifyNativeFacts(identity), []);
    identity.conversions[0].to = "bigint";
    assert.deepEqual(product.verifyNativeFacts(identity), []);
  });

  await suite.test("array and tuple holding are explicit, unique selected carrier facts", () => {
    const facts = nativeFactsFixture({ arrayHolding: "in-place", fixedArrayHolding: "by-reference" });
    const rows = facts.carrierHolding;
    assert.deepEqual(product.verifyNativeFacts(facts), []);
    assert.equal(product.nativeCarrierHoldingOf(rows, "array"), "in-place");
    assert.equal(product.nativeCarrierHoldingOf(rows, "fixed-array"), "by-reference");
    assert.equal(product.nativeCarrierHoldingOf(rows.filter(row => row.carrier !== "fixed-array"), "fixed-array"), null);
    const array = rows[0];
    const duplicate = [array, ...rows];
    assert.deepEqual(product.verifyNativeFacts({ ...facts, carrierHolding: duplicate }), [issue("native-fact-unique", "carrierHolding", 1)]);
    assert.equal(product.nativeCarrierHoldingOf(duplicate, "array"), null);
    assert.equal(product.nativeCarrierHoldingOf([{ carrier: "fixed-array", holding: "invalid" }], "fixed-array"), null);
    assert.equal(product.nativeCarrierHoldingOf(Array(22).fill(array), "array"), null);
    assert.equal(product.nativeCarrierHoldingOf(null, "array"), null);
    assert.equal(product.nativeCarrierHoldingOf(rows, "tuple"), null);
    const tuple = { carrier: "tuple", holding: "in-place" };
    const selected = { ...facts, carrierHolding: [...rows, tuple] };
    assert.deepEqual(product.verifyNativeFacts(selected), []);
    assert.equal(product.nativeCarrierHoldingOf(selected.carrierHolding, "tuple"), "in-place");
    const ambiguous = [...selected.carrierHolding, { ...tuple, holding: "by-reference" }];
    assert.equal(product.nativeCarrierHoldingOf(ambiguous, "tuple"), null);
    assert.deepEqual(product.verifyNativeFacts({ ...selected, carrierHolding: ambiguous }), [issue("native-fact-unique", "carrierHolding", rows.length + 1)]);
  });

  await suite.test("closed native facts reject missing fields, unknown laws and malformed rows without fallback", () => {
    assert.deepEqual(product.verifyNativeFacts(undefined), [issue("native-fact-value", "nativeFacts", null)]);
    const facts = nativeFactsFixture();
    assert.deepEqual(product.verifyNativeFacts({ ...facts, extentMember: "Length" }), []);
    for (const field of Object.keys(facts).filter(field => !Array.isArray(facts[field]) && field !== "geometry")) {
      const invalid = field === "extentMember" ? "" : "unknown";
      assert.deepEqual(product.verifyNativeFacts({ ...facts, [field]: invalid }), [issue("native-fact-value", field, null)], field);
    }
    const changes = {
      carrierHolding: [{ carrier: "unknown", holding: "in-place" }, { carrier: "bool", holding: "unknown" }],
      floatingFormats: [{ carrier: "int64", interchange: "ieee754-binary64", nanSignObservable: true, nanPayloadObservable: true, signalingNaNObservable: true },
        ...[{ interchange: "unknown" }, { nanSignObservable: "yes" }, { nanPayloadObservable: 1 }, { signalingNaNObservable: null }]
          .map(change => ({ ...facts.floatingFormats[0], ...change }))],
      nativeIntegerWidths: [{ carrier: "int64", bits: 64 }, ...[0, -1, NaN, Infinity, 1.5, {}, { minimum: 0 },
        { minimum: 1.5 }, { minimum: "32" }, null, []].map(bits => ({ carrier: "native-int", bits }))],
      integerOverflow: [{ carrier: "bool", operation: "add", result: "int64", law: "wrap" },
        { carrier: "int64", operation: "unknown", result: "int64", law: "wrap" },
        { carrier: "int64", operation: "add", result: "unknown", law: "wrap" },
        { carrier: "int64", operation: "add", result: "int64", law: "unknown" }],
      integerDivision: [
        ...[{ carrier: "float64" }, { carrier: "bigint" }, { carrier: "decimal" }, { carrier: "uint64" }, { zero: "ieee754" },
          { signedOverflow: null }, { signedOverflow: "wrap" }, { sign: "unknown" }, { operator: "+" }]
          .map(change => ({ ...facts.integerDivision[0], ...change })),
        ...[{ signedOverflow: "zero" }, { rounding: "unknown" }].map(change => ({ ...facts.integerDivision[1], ...change })),
      ],
      invalidShiftCount: [{ carrier: "float64", law: { kind: "fail", failure: "unwind" } }, { carrier: "int64", law: null },
        { carrier: "int64", law: { kind: "mask", mask: -1n } }, { carrier: "int64", law: { kind: "mask", mask: 1 } },
        { carrier: "int64", law: { kind: "unknown" } }, { carrier: "int64", law: { kind: "fail", failure: "unknown" } }],
    };
    for (const [field, rows] of Object.entries(changes)) for (const row of rows) {
      assert.deepEqual(product.verifyNativeFacts({ ...facts, [field]: [row] }), [issue("native-fact-value", field, 0)], field);
    }
    for (const field of ["outOfRange", "notANumber", "positiveInfinity", "negativeInfinity"]) {
      for (const invalid of [null, undefined, { kind: "unknown" }, { kind: "constant", value: 1 }, { kind: "fail", failure: "unknown" }]) {
        const changed = structuredClone(facts); changed.conversions[0][field] = invalid;
        assert.deepEqual(product.verifyNativeFacts(changed), [issue("native-fact-value", "conversions", 0)]);
      }
    }
    for (const change of [{ from: "unknown" }, { to: "float64" }, { rounding: "unknown" }]) {
      const changed = structuredClone(facts); Object.assign(changed.conversions[0], change);
      assert.deepEqual(product.verifyNativeFacts(changed), [issue("native-fact-value", "conversions", 0)]);
    }
    for (const field of Object.keys(facts).filter(field => Array.isArray(facts[field]))) {
      for (const rows of [undefined, [undefined], [null], Array(400)]) {
        assert.deepEqual(product.verifyNativeFacts({ ...facts, [field]: rows }), [issue("native-fact-value", field, Array.isArray(rows) && rows.length === 1 ? 0 : null)]);
      }
    }
    for (const geometry of [null, undefined, { layouts: null }]) assert.deepEqual(product.verifyNativeFacts({ ...facts, geometry }), [issue("native-fact-value", "geometry", null)]);
  });

  await suite.test("facts tables preserve exact order and unique identities, including all authored layout provenance", () => {
    const facts = nativeFactsFixture();
    for (const field of Object.keys(facts).filter(field => Array.isArray(facts[field]))) {
      const repeated = { ...facts, [field]: [facts[field][0], facts[field][0]] };
      assert.deepEqual(product.verifyNativeFacts(repeated), [issue("native-fact-unique", field, 1)], field);
    }
    const reversed = { ...facts, carrierHolding: [...facts.carrierHolding].reverse() };
    assert.equal(product.verifyNativeFacts(reversed).filter(value => value.rule === "native-fact-order").length,
      facts.carrierHolding.length - 1);
    const registration = { declaration: { providerId: "provider", providerVersion: "1", providerModuleId: "native", moduleSpecifier: "layout", exportId: "abi" },
      layout: { fingerprint: "abi", byteOrder: "little", addressWidth: 64 } };
    facts.geometry.layouts = [registration, registration];
    assert.deepEqual(product.verifyNativeFacts(facts), [issue("native-fact-unique", "geometry.layouts", 1)]);
    for (const field of Object.keys(registration.declaration)) {
      for (const invalid of ["", 0]) {
        const changed = structuredClone(registration); changed.declaration[field] = invalid;
        assert.deepEqual(product.verifyNativeFacts({ ...facts, geometry: { layouts: [changed] } }), [issue("native-fact-value", "geometry.layouts", 0)]);
      }
    }
    for (const change of [{ declaration: null }, { declaration: undefined }, { layout: null }, { layout: undefined },
      { layout: { ...registration.layout, fingerprint: "" } }, { layout: { ...registration.layout, fingerprint: 0 } },
      { layout: { ...registration.layout, byteOrder: "unknown" } }, { layout: { ...registration.layout, addressWidth: 16 } }]) {
      assert.deepEqual(product.verifyNativeFacts({ ...facts, geometry: { layouts: [{ ...registration, ...change }] } }), [issue("native-fact-value", "geometry.layouts", 0)]);
    }
    for (const row of [null, undefined]) {
      assert.deepEqual(product.verifyNativeFacts({ ...facts, geometry: { layouts: [row] } }), [issue("native-fact-value", "geometry.layouts", 0)]);
    }
  });

  await suite.test("floating encoding uses the supplied interchange and preserves every bit regardless of observability", () => {
    const facts = nativeFactsFixture();
    for (const [interchange, width] of [["ieee754-binary16", 16n], ["ieee754-binary32", 32n], ["ieee754-binary64", 64n]]) {
      const format = { ...facts.floatingFormats[0], interchange };
      assert.equal(product.floatingFormatWidth(format), Number(width));
      facts.floatingFormats = [format];
      assert.deepEqual(product.verifyNativeFacts(facts), []);
      const last = (1n << width) - 1n;
      for (const bits of [0n, 1n, 1n << (width - 1n), last]) {
        assert.equal(product.floatingBitsFit(bits, format), true);
        assert.equal(product.floatingBitsFit(bits, { ...format, nanSignObservable: false, nanPayloadObservable: false,
          signalingNaNObservable: false }), true);
      }
      for (const bits of [-1n, 1n << width, 1n << 4096n, 0, undefined]) assert.equal(product.floatingBitsFit(bits, format), false);
    }
    assert.equal(product.floatingBitsFit(0n, { ...facts.floatingFormats[0], interchange: "unknown" }), false);
    assert.equal(product.floatingFormatWidth({ ...facts.floatingFormats[0], interchange: "unknown" }), null);
    facts.floatingFormats = ["float16", "float32", "float64"].map(carrier => ({ ...facts.floatingFormats[0], carrier }));
    assert.deepEqual(product.verifyNativeFacts(facts), []);
    assert.equal(product.verifyNativeFacts({ ...facts, floatingFormats: [...facts.floatingFormats].reverse() }).filter(row => row.rule === "native-fact-order").length, 2);
  });

  await suite.test("floating arithmetic selects its exact operation law before opening the matching format", () => {
    const facts = nativeFactsFixture();
    const exact = facts.floatingFormats[0];
    const original = { kind: "resource-limit" };
    const observed = [];
    const readRows = (rows, label) => new Proxy(rows, { get(target, key, receiver) {
      if (typeof key === "string" && /^\d+$/u.test(key)) observed.push(`${label}:${key}`);
      return Reflect.get(target, key, receiver);
    } });
    const selected = {
      get floatingArithmetic() { observed.push("law"); return readRows(facts.floatingArithmetic, "law"); },
      get floatingFormats() { observed.push("format"); return readRows(facts.floatingFormats, "format"); },
    };
    const reads = ["law", "law:0", "law:1", "law:2", "format", "format:0"];
    for (let maximum = 0; maximum <= reads.length; maximum += 1) {
      let work = 0;
      observed.length = 0;
      const result = product.nativeFloatingArithmeticOf("float64", "*", selected, units => {
        if (work + units > maximum) return original;
        work += units;
        return null;
      });
      assert.deepEqual(observed, reads.slice(0, maximum));
      if (maximum < reads.length) assert.equal(result.stop, original);
      else assert.deepEqual(result, { kind: "complete", format: exact, law: "nearest-even-gradual-first-quiet" });
    }
    const formatOnly = { floatingArithmetic: [], get floatingFormats() { assert.fail("no format read without the selected law"); } };
    assert.deepEqual(product.nativeFloatingArithmeticOf("float64", "*", formatOnly, () => null), { kind: "complete", format: null, law: null });
    assert.deepEqual(product.nativeFloatingArithmeticOf("float64", "*", { ...facts,
      floatingFormats: [{ ...exact, interchange: "ieee754-binary32" }] }, () => null), { kind: "complete", format: null, law: null });
    const runtime = { ...facts, floatingArithmetic: [{ ...facts.floatingArithmetic[0], law: "target-runtime" }] };
    assert.deepEqual(product.verifyNativeFacts(runtime), []);
    assert.deepEqual(product.nativeFloatingArithmeticOf("float64", "*", runtime, () => null),
      { kind: "complete", format: exact, law: "target-runtime" });
    assert.deepEqual(product.nativeFloatingArithmeticOf("float64", "+", runtime, () => null),
      { kind: "complete", format: null, law: null });
    for (const operation of ["/", "%"]) {
      const selected = { ...facts, floatingArithmetic: [{ carrier: "float64", operation, law: "target-runtime" }] };
      assert.deepEqual(product.verifyNativeFacts(selected), []);
      assert.deepEqual(product.nativeFloatingArithmeticOf("float64", operation, selected, () => null),
        { kind: "complete", format: exact, law: "target-runtime" });
      const crossed = { ...facts, floatingArithmetic: [{ carrier: "float64", operation, law: "nearest-even-gradual-first-quiet" }] };
      assert.deepEqual(product.verifyNativeFacts(crossed), [issue("native-fact-value", "floatingArithmetic", 0)]);
      assert.deepEqual(product.nativeFloatingArithmeticOf("float64", operation, crossed, () => null),
        { kind: "complete", format: null, law: null });
    }
    const duplicate = { ...facts, floatingArithmetic: [facts.floatingArithmetic[0], ...facts.floatingArithmetic] };
    assert.equal(product.verifyNativeFacts(duplicate).some(row => row.rule === "native-fact-unique" && row.site.field === "floatingArithmetic"), true);
  });

  await suite.test("floating widening admits a complete native integer domain and preserves its original first read cuts", () => {
    const facts = nativeFactsFixture();
    const format = facts.floatingFormats[0];
    for (const [primitive, bits, signed, fits] of [
      ["int32", 32, true, true], ["uint32", 32, false, true], ["int64", 64, true, false],
      ["native-int", 54, true, true], ["native-uint", 54, false, false], ["native-int", 55, true, false],
    ]) {
      const policy = { ...facts, nativeIntegerWidths: [{ carrier: primitive, bits }] };
      const actual = product.nativeIntegerFloatingFitOf(primitive, format, policy, () => true);
      assert.deepEqual(actual, fits ? { kind: "fits", bits, signed } : { kind: "does-not-fit" });
    }
    assert.deepEqual(product.nativeIntegerFloatingFitOf("native-int", format, { ...facts, nativeIntegerWidths: [] }, () => true),
      { kind: "missing-native-width", carrier: "native-int" });
    const required = ["format", "row", "bits"];
    for (let maximum = 0; maximum <= 3; maximum += 1) {
      const reads = [];
      const profile = { ...format, get interchange() { reads.push("format"); return format.interchange; } };
      const domain = { ...facts, nativeIntegerWidths: [
        { get carrier() { reads.push("row"); return "native-int"; }, get bits() { reads.push("bits"); return 54; } },
      ] };
      let remainder = maximum;
      const result = product.nativeIntegerFloatingFitOf("native-int", profile, domain, work => {
        if (work > remainder) return false;
        remainder -= work;
        return true;
      });
      assert.deepEqual(reads, maximum === 0 ? [] : maximum < 3 ? required.slice(0, 1) : required);
      assert.deepEqual(result, maximum === 3 ? { kind: "fits", bits: 54, signed: true } : { kind: "resource-stop" });
    }
  });

  await suite.test("floating arithmetic requires the exact selected integer width, not its portable literal bound", () => {
    const facts = nativeFactsFixture();
    const floating = { kind: "primitive", primitive: "float64", type: 0 };
    const integer = { kind: "primitive", primitive: "native-int", type: 1 };
    const exact = { ...facts, nativeIntegerWidths: [{ carrier: "native-int", bits: 32 }] };
    const portable = { ...facts, nativeIntegerWidths: [{ carrier: "native-int", bits: {
      get minimum() { assert.fail("An arithmetic widening cannot read the portable literal domain"); },
    } }] };
    const stop = { kind: "resource-limit" };
    for (const [left, right, widening] of [[integer, floating, "left"], [floating, integer, "right"]]) {
      let total = 0;
      const select = (profile, admit) => product.nativeFloatingOperandsOf(left, right, "*", profile, admit);
      assert.deepEqual(select(exact, count => { total += count; return null; }),
        { kind: "complete", carrier: "float64", type: floating.type, widening, law: "nearest-even-gradual-first-quiet" });
      for (let maximum = 0; maximum < total; ++maximum) {
        let remaining = maximum;
        const result = select(exact, count => { if (remaining < count) return stop; remaining -= count; return null; });
        assert.equal(result.kind, "resource-stop");
        assert.equal(result.stop === stop, true);
      }
      assert.deepEqual(select(portable, () => null), { kind: "unavailable", reason: "width" });
    }
  });

  await suite.test("integer flow selects the actual interchange without opening an arithmetic law or rereading its format", () => {
    const facts = nativeFactsFixture();
    const reads = [];
    const stop = { kind: "resource-limit" };
    const term = primitive => ({ kind: "primitive", primitive });
    const format = { ...facts.floatingFormats[0],
      get interchange() { reads.push("interchange"); return "ieee754-binary64"; } };
    const formats = [format];
    Object.defineProperty(formats, 0, { get() { reads.push("row"); return format; } });
    const profile = {
      get floatingFormats() { reads.push("table"); return formats; },
      get nativeIntegerWidths() { assert.fail("fixed-width input must not open pointer width rows"); },
      get floatingArithmetic() { assert.fail("pure embedding must not open an arithmetic law"); },
    };
    for (let maximum = 0; maximum <= 3; maximum += 1) {
      reads.length = 0;
      let work = 0;
      const result = product.nativeIntegerFloatingFlowOf(term("int32"), term("float64"), profile, amount => {
        if (work + amount > maximum) return stop;
        work += amount;
        return null;
      });
      assert.deepEqual(reads, maximum === 0 ? [] : maximum === 1 ? ["table"] : ["table", "row", "interchange"]);
      if (maximum < 3) assert.equal(result.stop, stop);
      else {
        const { format: selected, ...geometry } = result;
        assert.equal(selected, format);
        assert.deepEqual(geometry, { kind: "fits", width: 64, bits: 32, signed: true });
      }
    }
    assert.deepEqual(product.nativeIntegerFloatingFlowOf(term("int64"), term("float64"), facts, () => null), { kind: "does-not-fit" });
    assert.deepEqual(product.nativeIntegerFloatingFlowOf(term("int32"), term("float32"), facts, () => null), { kind: "unavailable" });
    assert.deepEqual(product.nativeIntegerFloatingFlowOf(term("int32"), term("float64"), { ...facts, floatingFormats: [] }, () => null),
      { kind: "unavailable" });
    assert.deepEqual(product.nativeIntegerFloatingFlowOf(term("float64"), term("int32"), profile, () => assert.fail("not a candidate")),
      { kind: "unavailable" });
  });
}
