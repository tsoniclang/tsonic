import { intended as cases } from "../cases/comparison/intended.mjs";

const section = "high-level design, section 11";
const union = "Code outside cannot tell the arms of such a union apart, so the export is refused (JS_ENTRY, design of the output, section 5).";

// Projects for which 0.2.0 does something else on purpose: the name and the reason. A case is listed with the cases.
const projects = new Map([
    ["recorded/closing/a-finalizer-of-a-sequence-fails-inside-a-handler", "The finalizers of a sequence run once (design of the output, section 8)."],
    ["recorded/closing/a-finalizer-of-a-task-fails-inside-a-handler", "The finalizers of a task run once (design of the output, section 8)."],
    ["recorded/examples/driver-points-to-unknown-escapes-and-the-first", "0.2.0 accepts an unknown escape (" + section + ")."],
    ["recorded/examples/driver-points-to-unknown-escapes-and-the-first-2", "0.2.0 joins a return with the next line (" + section + ")."],
    ["recorded/examples/example-mix", "A changeable input is a `Location` in the list of exports (design of the output, section 5)."],
    ["recorded/examples/example-audio", "An object is passed itself if the function does not replace it (design of the output, section 5)."],
    ["recorded/cost/private-constants-stay-inside-field-comparisons", "An object that no declaration lets anybody change is shared. The recorded client writes to a readonly field (design of the layout, section 2)."],
    ["cases/loans/choices/absent-arms:place-without-the-payload-7", "A changeable input that nobody writes is `Direct` in the list of exports (design of the output, section 5)."],
    ["cases/loans/choices/absent-arms:place-without-the-payload-17", "A changeable input is a `Location` in the list of exports (design of the output, section 5)."],
    ["cases/interfaces/interface-duties:choice-changeable-6", "An object is passed itself if the function does not replace it (design of the layout, section 3)."],
    ["recorded/borrows/example-selector-writes-through-a-callable", "An object is passed itself if the function does not replace it (design of the output, section 5)."],
    ["cases/ownership/places/idle-owners:an-arm-with-a-release", union],
    ["cases/ownership/control/known-arms:one-test-after-another", union],
    ["cases/ownership/control/known-arms:a-failure-in-the-other-arm", union],
    ["cases/modules/names/language-names:numbers-access-and-errors", "A changeable input is a `Location` in the list of exports (design of the output, section 5)."],
    ["recorded/language/a-type-error-together-with-an-ownership-error", "0.2.0 also reports ownership in a function with a type error (" + section + ")."],
    ["recorded/limits/evaluation-bytes", "Only what an evaluation allocates counts as bytes, so this loop ends at its steps (low-level design, part 7, section 3)."],
    ["recorded/language/a-generic-requirement-that-becomes-nullable", "0.2.0 refuses the implementation (" + section + ")."],
    ["recorded/language/a-releasable-arm-moved-out-of-a-union", "0.2.0 loses the value of the arm (" + section + ")."],
]);

// The entries for cases are checked by the command for cases, which compares more of a finding than this one.
export function listedHere(name) { return projects.has(name); }

export function entryFor(name) {
    const original = name.replace(/^variants\//, "cases/");
    return projects.get(original) ?? cases.get(original.replace(/^cases\//, ""));
}
