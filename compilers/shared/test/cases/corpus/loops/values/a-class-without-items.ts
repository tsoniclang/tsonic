class Bag { items: int32[]; constructor() { this.items = []; } }
export function run(bag: Bag): void { for (const item of bag) {} }