export {
    nativeSpec, nativePolicy, keyType, keyExtractable, keyUsages, keyName, keyHash, keyLength, keyModulus,
    keyExponent, keyCurve, generateSecret, importSecret, exportSecret, generatePair, publicHandle, privateHandle,
    importDer, exportDer, NativeSpec, NativePair
} from "platform:crypto/keys";

// The key owns its metadata and all native material.
