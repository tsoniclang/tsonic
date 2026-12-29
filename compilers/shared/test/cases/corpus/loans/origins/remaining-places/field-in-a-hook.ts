class W { x: mut<H>; constructor(x: mut<H>) { this; } }
class H { constructor() {} @drop end(this: mut<H>): void { const w = new W(this); } }