import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

class Contents {
    bytes: uint8[];
    fields: string[];

    constructor(bytes: owned<uint8[]>, fields: owned<string[]>) {
        this.bytes = move(bytes);
        this.fields = move(fields);
    }
}

export class NativeEvent implements Clone {
    readonly kind: uint32;
    readonly id: uint32;
    readonly code: uint32;
    private readonly contents: Rc<Mutex<Contents>>;

    constructor(kind: uint32, id: uint32, code: uint32, bytes: owned<uint8[]>, fields: owned<string[]>) {
        this.kind = kind;
        this.id = id;
        this.code = code;
        this.contents = new Rc<Mutex<Contents>>(new Mutex<Contents>(new Contents(move(bytes), move(fields))));
    }

    bytes(): uint8[] {
        let guard = this.contents.value.lock();
        return replace(guard.value.bytes, []);
    }

    fields(): string[] {
        let guard = this.contents.value.lock();
        return replace(guard.value.fields, []);
    }
}

export function eventKind(event: NativeEvent): uint32 {
    return event.kind;
}
export function eventStream(event: NativeEvent): uint32 {
    return event.id;
}
export function eventCode(event: NativeEvent): uint32 {
    return event.code;
}
export function eventBytes(event: NativeEvent): uint8[] {
    return event.bytes();
}
export function eventFields(event: NativeEvent): string[] {
    return event.fields();
}
