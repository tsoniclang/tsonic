class Name<T> { text: string; constructor() { this.text = ""; } }
class Box<T> { value: T | null; constructor() { this.value = null; } }
export function quiet(items: mut<Name<Task<void>>[]>): int32 { try { items.clear(); return 1; } catch (e) {} }
export function fails(items: mut<Box<Task<void>>[]>): int32 { try { items.clear(); return 1; } catch (e) {} }