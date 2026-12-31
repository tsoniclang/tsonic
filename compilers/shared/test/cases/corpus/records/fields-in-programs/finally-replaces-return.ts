function none(b: boolean, log: mut<int32[]>): void { try { try { if (b) { log.push(1); throw new Error("a"); } log.push(2); return; } finally { log.push(3); throw new Error("done"); } } catch { return; } }
function pick(b: boolean): string | int32 { try { try { if (b) return "a"; return 2; } finally { if (!b) throw new Error("c"); } } catch (e) { return e.message; } }
export function log(b: boolean): int32[] { let all: int32[] = []; none(b, all); return move(all); }
export function shown(b: boolean): string { const value = pick(b); return is<string>(value) ? value : "number"; }