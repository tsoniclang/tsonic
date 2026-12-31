class Fault {
    code: int32 | null;
    text: string | null;
    constructor(code: int32 | null, text: owned<string | null>) { this.code = code; this.text = move(text); }
    name(): string | null { return this.text === null ? null : this.text.clone(); }
}
function native(fault: Fault): int32 | string | null { const code = fault.code; return code === null ? fault.name() : code; }
function shown(value: int32 | string | null): string { return value === null ? "none" : is<string>(value) ? value.clone() : `${value}`; }
export function run(): string {
    return `${shown(native(new Fault(4, "a")))} ${shown(native(new Fault(null, "b")))} ${shown(native(new Fault(null, null)))}`;
}
