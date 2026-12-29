import type { Duplex as NodeDuplex } from "stream";
import type { Duplex } from "../stream";
import { duplexFromNative as streamDuplexFromNative } from "../stream/platform";
import { duplexStream } from "./handles";

export function duplexFromNative(socket: NodeDuplex): Duplex {
    return streamDuplexFromNative(duplexStream(socket));
}
