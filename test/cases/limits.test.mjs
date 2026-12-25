import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "./current.mjs";
import { compare } from "./comparison/compare.mjs";
import { cut, smallest } from "./comparison/limits.mjs";
import { projectOf, readCases } from "./read.mjs";

// These allowances interrupt different operations. They are inputs. Each compiler finds its own boundary.
const settings = {
    nodes: {
        "classes/class-constants:private-behind-a-module": [2, 3, 16, 21, 22, 23],
        "concurrency/async/arrows:nothing-says-it": [3],
        "concurrency/guards/locks:names-library-program-2": [7],
        "failure/handlers/paths:return-jump-or-throw-finalizer-6": [4, 7],
        "functions/remaining/refusals:operator": [9],
        "generics/constructors/bounds:no-entries-in-the-method": [14, 15, 16, 20, 21],
        "generics/numbers/operators:as-a-key": [16],
        "lists/spread:nothing-after-the-dots": [4],
        "loops/parts:a-loan-does-not-outlive-its-round": [1, 15, 25, 26, 37, 39],
        "numbers/expressions/steps:for-begins-with-it": [8, 11, 15],
        "records/places:a-failing-place-keeps-the-first": [10, 17, 24],
        "records/places:a-rest-of-a-record": [15, 18, 19, 20, 30],
        "records/spread:nothing-after-the-dots": [4],
        "syntax/arrays:a-negative-extent": [6],
        "syntax/bound-members:parentheses-2": [5],
        "syntax/import-aliases:call-with-type-as-as": [4],
        "text/templates:an-empty-value": [2, 3],
        "unions/switch:in-an-arrow": [10, 23, 24, 25, 26, 28],
        "unions/switch:only-default": [7],
    },
    diagnostics: {
        "ast/not-shown:a-node-has-an-identity": [0],
        "classes/class-constants:another-value": [0],
        "classes/classes:class-type-namespaces-strict-identity-5": [0],
        "classes/fields:constructor-completion-read-authority-visibility-1": [0],
        "classes/hook-declarations:drop-hook-takes-only-mutable-2": [0],
        "concurrency/inputs/boundaries:retained-access-cannot-come-from-3": [0],
        "concurrency/inputs/boundaries:retained-access-cannot-come-from-4": [0],
        "concurrency/threads/bounds:release-of-the-function-of-the-caller": [0],
        "concurrency/threads/one-thread:a-function-value": [0],
        "constants/narrowing/values-in-a-test:with-the-storage-of-a-type": [1],
        "constants/requests/module-constants:constant-binding-independent-order-shadowed-9": [0],
        "generics/arguments/calls:generic-implementation-cannot-add-value-1": [0],
        "generics/arguments/defaults:order": [0, 3],
        "generics/arguments/type-constructors:constructor-arity-explicit-positive-core-3": [0],
        "generics/bounds/capabilities:claims-require-actual-field-but-7": [0],
        "generics/bounds/capabilities:only-actual-type-value-bindings-3": [0],
        "generics/bounds/capabilities:opt-canonical-order-independent-never-3": [0],
        "generics/bounds/shape-bounds:two-types-for-one-name": [0],
        "generics/bounds/shape-bounds:written-in-a-signature": [0],
        "generics/bounds/transfer-bounds:unused-generic-body-gets-only-5": [0],
        "generics/constructors/bounds:a-class-and-one-number": [1, 2],
        "generics/constructors/bounds:a-type-parameter": [2],
        "generics/constructors/bounds:twice-the-same": [0],
        "generics/instances/endless-types:interface": [0],
        "generics/static/arguments:bounds-value-namespace-ordinary-types-1": [0],
        "interfaces/interfaces:matching-requires-public-instance-methods-14": [0],
        "modules/descriptions/left-out-functions:imported": [0],
        "modules/forms/constant-forms:other-value": [0],
        "modules/names/all-names:a-described-module": [0],
        "modules/names/double-names:two-declarations-that-nobody-uses": [0],
        "modules/names/language-names:old-index-type": [1],
        "modules/names/locals:binder-predeclares-each-whole-block-15": [0],
        "modules/projects/packages:language-left-out": [0],
    },
    work: {
        "arrays/binders:array-index-slots-require-declared-10": [75],
        "closures/arrows/unions:one-structural-callable-head-exposes-2": [176, 178],
        "closures/arrows/unions:written-components-not-body-operations-5": [95],
        "closures/calls/changing-functions:function-changes-capture-stays-where-11": [28, 88],
        "closures/calls/contextual-calls:arrow-waits-14": [212],
        "concurrency/threads/transfer:sequence-start-1": [67],
        "constants/narrowing/patterns:a-circle": [83, 86, 103],
        "constants/requests/order:argument-first-6": [155, 157, 158, 167, 187],
        "failure/handlers/constructors:new-object-complete-when-return-6": [110, 133, 137, 221, 228, 231, 238, 245],
        "functions/arguments/named-arguments:static-selection-chooses-correct-namespace-4": [89, 90, 103, 186, 208],
        "functions/remaining/arguments:part-of-the-array-cannot-leave": [102, 104, 106],
        "generics/bounds/transfer-bounds:required-value-propagates-before-aliases-5": [62],
        "generics/constructors/bounds:a-result-is-no-argument": [57, 69, 70],
        "generics/constructors/bounds:no-entries-in-the-method": [99],
        "generics/constructors/container-functions:alias-two-inputs": [141, 192, 206],
        "generics/instances/claims:wrong-bound-after-the-claim": [119, 195, 238, 243, 247, 249, 252],
        "generics/instances/endless-types:two-classes": [137],
        "interfaces/bound-arguments:recursive-dependent-bounds-use-full-8": [170, 171, 172, 173],
        "lists/spread:any-type-that-is-only-lent": [98, 151, 155, 168],
        "loops/parts:a-rest-of-a-lent-item": [79, 88, 91, 92, 94],
        "modules/callbacks/inputs:a-field-without-a-statement": [194, 198],
        "modules/callbacks/positions:a-function-as-a-type-argument": [112, 115, 120, 123],
        "modules/classes/results:type-parameter-from-the-input-only": [84, 140],
        "modules/descriptions/external-crossings:a-field-from-a-loan-in-an-owned-input": [72, 156, 217, 219, 222],
        "modules/forms/classes:other-constructor": [66],
        "modules/forms/classes:threads-of-a-lock-in-a-shared-value": [150, 156, 159],
        "modules/forms/constant-forms:array": [85, 86],
        "modules/forms/types:other-alias": [62],
        "modules/names/all-names:a-name-that-no-file-declares": [4],
        "records/refused-parts:a-private-field-of-a-new-value": [91, 93],
        "records/shape-loans:an-open-member-has-no-such-field": [100],
        "results/calls:a-variable-with-a-type": [94, 127, 130, 216, 275, 283],
    },
};

const trials = [
    "records/literals:a-union-in-a-union",
    "records/spread:a-union-by-its-types",
    "records/spread:no-member-has-these-names",
];

test("an interrupted check gives only the exhausted limit and a sufficient allowance gives the full result", async () => {
    const cases = new Map((await readCases()).map(({ name, content }) => [name, content]));
    for (const [dimension, samples] of Object.entries(settings)) {
        for (const [name, allowances] of Object.entries(samples)) {
            const content = cases.get(name);
            assert.ok(content, name);
            const project = projectOf(content), normal = current.check(project);
            assert.deepEqual(compare(project, content, normal), [], name);
            const boundary = smallest(current.check, project, dimension);
            assert.ok(boundary, name);
            const { enough, at } = boundary;
            for (const limit of new Set([...allowances, enough - 1, enough, enough + 1])) {
                if (limit < 0 || limit > project.limits[dimension]) continue;
                const actual = at(limit), where = name + ", " + dimension + " " + limit;
                if (limit < enough) assert.equal(actual.limited?.dimension, dimension, where);
                else assert.deepEqual(actual, normal, where);
            }
        }
    }
    // Discovering spread fields and trying members each open a probe. A limit can interrupt either one.
    for (const name of trials) {
        const content = cases.get(name);
        assert.ok(content, name);
        const project = projectOf(content), normal = current.check(project);
        assert.deepEqual(compare(project, content, normal), [], name);
        const { differences, outcome } = cut(current.check, project, "work");
        assert.deepEqual(differences, [], name);
        assert.deepEqual(outcome, normal, name);
    }
});
