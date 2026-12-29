import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { Endpoint, close, adopt as adoptResource } from "./io";

// Only the caller that receives a fresh descriptor creates an owning
// handle. A lease can supply no ownership transfer.
export function adopt(file: SafeFileHandle): Endpoint {
    try {
        return adoptResource(file);
    } catch (error) {
        file.Dispose();
        throw move(error);
    }
}

// The caller reserves the entire empty destination before requesting
// descriptors and wraps each file before publishing the first endpoint.
export function install(files: SafeFileHandle[], handles: mut<Endpoint[]>): void {
    try {
        for (const file of files) {
            handles.push(adopt(file));
        }
    } catch (error) {
        // adopt disposed the failed handle. Retire all later and earlier owners.
        for (let i = handles.len() + 1; i < files.len(); i += 1) {
            files[i].Dispose();
        }
        for (const handle of handles) {
            close(handle);
        }
        throw move(error);
    }
}
