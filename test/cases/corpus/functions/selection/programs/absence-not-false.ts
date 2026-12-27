export function numberOr(v: int32 | null): int32 { return v ?? 17; }
export function textOr(v: string | undefined): string { return v ?? "fallback"; }
export function truthOr(v: boolean | null | undefined): boolean { return v ?? true; }
export function fromNull(): boolean { return truthOr(null); }
export function fromUndefined(): boolean { return truthOr(undefined); }

export function fromNoText(): string { return textOr(undefined); }