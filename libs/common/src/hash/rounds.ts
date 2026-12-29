// LLD-crypto §3. Each derivation owns its counter and all intermediate bytes.
import { Mac, mac as authenticate } from "./mac";
import { checkHkdf, checkPbkdf2 } from "./limits";
import { append } from "./words";

function collect(output: mut<uint8[]>, block: Slice<uint8>, length: uint32): void {
    const remaining = length - output.len();
    const count = remaining < block.len() ? remaining : block.len();
    for (let i: uint32 = 0; i < count; i += 1) {
        output.push(block[i]);
    }
}

// RFC 5869 §2.
export function hkdf(name: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[] {
    checkHkdf(name, info, length);
    const expand = new Mac(name, authenticate(name, salt, key));
    let result: uint8[] = [];
    result.reserve(length);
    let previous: uint8[] = [];
    let counter: uint32 = 1;
    while (result.len() < length) {
        let state = expand.start();
        state.update(previous);
        state.update(info);
        const suffix: uint8[1] = [uint8(counter)];
        state.update(suffix);
        previous = expand.finish(state);
        collect(result, previous, length);
        counter += 1;
    }
    return move(result);
}

function block(mac: Mac, salt: Slice<uint8>, iterations: uint32, index: uint32): uint8[] {
    let suffix: uint8[] = [];
    append(suffix, uint64(index), 4, false);
    let state = mac.start();
    state.update(salt);
    state.update(suffix);
    let previous = mac.finish(state);
    let result: uint8[] = [...previous];
    for (let turn: uint32 = 1; turn < iterations; turn += 1) {
        previous = mac.sign(previous);
        for (let i: uint32 = 0; i < previous.len(); i += 1) {
            result[i] ^= previous[i];
        }
    }
    return move(result);
}

// RFC 8018 §5.2.
export function pbkdf2(
    name: string,
    password: Slice<uint8>,
    salt: Slice<uint8>,
    iterations: uint32,
    length: uint32,
): uint8[] {
    checkPbkdf2(name, iterations, length);
    const mac = new Mac(name, password);
    let result: uint8[] = [];
    result.reserve(length);
    let counter: uint32 = 1;
    while (result.len() < length) {
        collect(result, block(mac, salt, iterations, counter), length);
        counter += 1;
    }
    return move(result);
}
