import { toBytes } from "../text";
import { standard, close, waitReady } from "platform:io";
import { write } from "../io";
import { advanceWrite } from "../stream";

export function writeStandard(fd: int32, text: string): void {
    const bytes = text.toBytes();
    if (bytes.len() === 0) {
        return;
    }
    const port = standard(fd);
    try {
        let offset: uint32 = 0;
        while (offset < bytes.len()) {
            const n = write(port, bytes.slice(offset), null);
            if (n === null) {
                throw new Error("EPIPE: Broken pipe");
            }
            if (n === 0) {
                waitReady([port], [true], -1);
            } else {
                offset = advanceWrite(bytes.len(), offset, n, false);
            }
        }
    } finally {
        close(port);
    }
}
