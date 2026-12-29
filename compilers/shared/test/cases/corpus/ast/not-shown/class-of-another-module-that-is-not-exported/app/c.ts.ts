class Inner { n: int32; constructor() { this.n = 1; } }
class Bad { run: Task<int32>; constructor(run: owned<Task<int32>>) { this.run = move(run); } }
export class Good { inner: Inner[]; constructor() { this.inner = []; } }
export class Wrong { bad: Bad[]; constructor() { this.bad = []; } }