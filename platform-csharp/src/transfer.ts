import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { Endpoint } from "./io";

// Only the caller that receives a fresh descriptor creates an owning
// handle. A lease can supply no ownership transfer.
export function adopt(file: SafeFileHandle): Endpoint {
    try { return new Endpoint(file); }
    catch (error) {
        file.Dispose();
        throw move(error);
    }
}
