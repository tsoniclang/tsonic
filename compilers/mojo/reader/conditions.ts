// LLD 10 and shared part 14. The command sends evidence through Answer.
// Only the shared checker compares it to the author's declaration.
export class Unknown implements Copy {}
export class None implements Copy {}
export class Required implements Copy {}
export class Stated implements Copy {
    // Null here means the explicit above-minimum predicate.
    readonly text: string | null;
    constructor(text: string | null) {
        if (text !== null && text.trim().isEmpty()) {
            throw new Error("Empty Mojo safety condition");
        }
        this.text = text;
    }
}
export type ConditionEvidence = Unknown | None | Required | Stated;

// A Safety section is explicit evidence. Never publish generated text for a
// missing statement. An unsafe operation still has an obligation without prose.
export function evidence(proved: boolean, name: string, documentation: string): ConditionEvidence {
    if (proved) {
        return new None();
    }
    let safety = false;
    for (const line of documentation.split("\n")) {
        const text = line.trim();
        if (safety && !text.isEmpty()) {
            return new Stated(documentation);
        }
        if (text.startsWith("Safety:") || text.startsWith("Safety requirements:")) {
            if (text !== "Safety:" && text !== "Safety requirements:") {
                return new Stated(documentation);
            }
            safety = true;
        }
    }
    if (safety || name.startsWith("unsafe_")) {
        return new Required();
    }
    return new Unknown();
}
