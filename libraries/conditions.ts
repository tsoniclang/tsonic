// Part 11 §4. Do not pass synthesized direct-call warning text as evidence.
import { type ConditionEvidence, Unknown, None, Stated, validEvidence } from "@source/conditions";
import { AboveMinimum, Residual } from "@source/facts";
import type { Item } from "./links";

export function statedCondition(value: string, text: string): ConditionEvidence {
    if (value === "nothing" && text.isEmpty) return new None();
    if (value === "minimum" && text.isEmpty) return new Stated(new AboveMinimum());
    if (value !== "text" || text.trim().isEmpty) throw new Error("Invalid evidence for a native condition");
    return new Stated(new Residual(text));
}

export function readerCondition(item: Item, subject: string, position: uint32): ConditionEvidence {
    const whole = subject === "whole" && position === 0;
    const condition = item.condition;
    if (whole && condition !== null) return condition;
    let answer: ConditionEvidence = new Unknown();
    for (const fact of item.facts) {
        if (fact.subject !== subject || fact.position !== position || fact.name !== "requires") continue;
        if (!is<Unknown>(answer)) throw new Error("Repeated native condition");
        answer = statedCondition(fact.value, fact.other);
    }
    if (!validEvidence(answer)) throw new Error("Malformed native evidence");
    return answer;
}
