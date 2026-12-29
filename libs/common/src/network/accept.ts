import { toBytes } from "../text";
import { digest } from "../hash/digest";
import { encodeBytes } from "../text/base64";

export function webSocketAccept(key: string): string {
    const challenge = key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    return encodeBytes(digest("sha1", challenge.toBytes()), false);
}
