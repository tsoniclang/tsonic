export function numberOr(v: int32 | null): int32 { return v ?? 17; }
export function textOr(v: string | null): string { return v ?? "fallback"; }
export function truthOr(v: boolean | null | null): boolean { return v ?? true; }
export function fromNull(): boolean { return truthOr(null); }
export function fromMissingFlag(): boolean { const missing: boolean | null = null; return truthOr(missing); }

export function fromNoText(): string { return textOr(null); }