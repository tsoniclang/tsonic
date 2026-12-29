class View { tasks: borrow<Slice<Task<void>>, tasks>; constructor(tasks: Slice<Task<void>>) { this.tasks = tasks; } }
class Owner { tasks: Task<void>[]; constructor() { this.tasks = []; } }
export function quiet(all: mut<View[]>): int32 { try { all.clear(); return 1; } catch (e) {} }
export function fails(all: mut<Owner[]>): int32 { try { all.clear(); return 1; } catch (e) {} }