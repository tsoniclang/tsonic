import { intended as cases } from "../cases/intended.mjs";

const section = "high-level design, section 11";

// Projects for which 0.2.0 does something else on purpose: the name and the reason. A case is listed with the cases.
const projects = new Map([
    ["recorded/closing/a-finalizer-of-a-sequence-fails-inside-a-handler", "The finalizers of a sequence run once (design of the output, section 8)."],
    ["recorded/closing/a-finalizer-of-a-task-fails-inside-a-handler", "The finalizers of a task run once (design of the output, section 8)."],
    ["recorded/examples/driver-points-to-unknown-escapes-and-the-first", "0.2.0 accepts an unknown escape (" + section + ")."],
    ["recorded/examples/driver-points-to-unknown-escapes-and-the-first-2", "0.2.0 joins a return with the next line (" + section + ")."],
    ["recorded/language/a-type-error-together-with-an-ownership-error", "0.2.0 also reports ownership in a function with a type error (" + section + ")."],
    ["recorded/language/a-generic-requirement-that-becomes-nullable", "0.2.0 refuses the implementation (" + section + ")."],
    ["recorded/language/a-releasable-arm-moved-out-of-a-union", "0.2.0 loses the value of the arm (" + section + ")."],
]);

export function reasonFor(name) { return projects.get(name) ?? cases.get(name.replace(/^cases\//, "")) ?? null; }
