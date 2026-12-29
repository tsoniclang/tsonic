async function pause(): Task<void> {}
export class B { items: int32[]; constructor() { this.items = [1]; } async all(): Task<void> { for (const n of this.items) await pause(); } }