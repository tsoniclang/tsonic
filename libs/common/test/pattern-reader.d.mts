export type PatternCase = [
    text: string,
    valid: boolean,
    place?: string | null,
    reason?: string | null,
    random?: boolean,
];
export function checkPatterns(cases: PatternCase[]): void;
