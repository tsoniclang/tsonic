class Names { async: int32; constructor() { this.async = 1; } }
class Calls { async(): int32 { return 2; } static static(): int32 { return 3; } }
export function run(): int32 { return new Names().async + new Calls().async() + Calls.static(); }