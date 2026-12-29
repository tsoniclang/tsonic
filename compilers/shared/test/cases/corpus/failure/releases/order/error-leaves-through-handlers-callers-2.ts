function pass(q: boolean): void { try { if (q) throw new Error("a"); } catch (e) { throw move(e); } }
export function f(q: boolean): int32 { try { pass(q); } catch { return 1; } return 2; }