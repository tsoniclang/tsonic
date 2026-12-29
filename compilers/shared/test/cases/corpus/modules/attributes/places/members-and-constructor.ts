attr(deprecated("Use Counter"), { value: deprecated("count"), constructor: deprecated("use create"), get: [inline, deprecated("read")] });
class Box {
    value: int32;
    constructor(value: int32) { this.value = value; }
    get(): int32 { return this.value; }
}
export function run(): int32 { return new Box(13).get(); }