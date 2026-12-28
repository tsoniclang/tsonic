import { find } from "common:text";
import { parse, stringify } from "@tsonic/json";

function signedLimits(): void {
    if (stringify<int8>(parse<int8>("-128")) !== "-128") throw new Error("int8 boundary");
    if (stringify<int8>(parse<int8>("127")) !== "127") throw new Error("int8 boundary");
    let rejected1 = false;
    try { parse<int8>("-129"); } catch (e) { rejected1 = e.message.find("expected int8") !== null; }
    if (!rejected1) throw new Error("int8 range -129");
    let rejected2 = false;
    try { parse<int8>("128"); } catch (e) { rejected2 = e.message.find("expected int8") !== null; }
    if (!rejected2) throw new Error("int8 range 128");
    if (stringify<int16>(parse<int16>("-32768")) !== "-32768") throw new Error("int16 boundary");
    if (stringify<int16>(parse<int16>("32767")) !== "32767") throw new Error("int16 boundary");
    let rejected3 = false;
    try { parse<int16>("-32769"); } catch (e) { rejected3 = e.message.find("expected int16") !== null; }
    if (!rejected3) throw new Error("int16 range -32769");
    let rejected4 = false;
    try { parse<int16>("32768"); } catch (e) { rejected4 = e.message.find("expected int16") !== null; }
    if (!rejected4) throw new Error("int16 range 32768");
    if (stringify<int32>(parse<int32>("-2147483648")) !== "-2147483648") throw new Error("int32 boundary");
    if (stringify<int32>(parse<int32>("2147483647")) !== "2147483647") throw new Error("int32 boundary");
    let rejected5 = false;
    try { parse<int32>("-2147483649"); } catch (e) { rejected5 = e.message.find("expected int32") !== null; }
    if (!rejected5) throw new Error("int32 range -2147483649");
    let rejected6 = false;
    try { parse<int32>("2147483648"); } catch (e) { rejected6 = e.message.find("expected int32") !== null; }
    if (!rejected6) throw new Error("int32 range 2147483648");
    if (stringify<int64>(parse<int64>("-9223372036854775808")) !== "-9223372036854775808") throw new Error("int64 boundary");
    if (stringify<int64>(parse<int64>("9223372036854775807")) !== "9223372036854775807") throw new Error("int64 boundary");
    let rejected7 = false;
    try { parse<int64>("-9223372036854775809"); } catch (e) { rejected7 = e.message.find("expected int64") !== null; }
    if (!rejected7) throw new Error("int64 range -9223372036854775809");
    let rejected8 = false;
    try { parse<int64>("9223372036854775808"); } catch (e) { rejected8 = e.message.find("expected int64") !== null; }
    if (!rejected8) throw new Error("int64 range 9223372036854775808");
}

function unsignedLimits(): void {
    if (stringify<uint8>(parse<uint8>("0")) !== "0") throw new Error("uint8 boundary");
    if (stringify<uint8>(parse<uint8>("255")) !== "255") throw new Error("uint8 boundary");
    let rejected9 = false;
    try { parse<uint8>("-1"); } catch (e) { rejected9 = e.message.find("expected uint8") !== null; }
    if (!rejected9) throw new Error("uint8 range -1");
    let rejected10 = false;
    try { parse<uint8>("256"); } catch (e) { rejected10 = e.message.find("expected uint8") !== null; }
    if (!rejected10) throw new Error("uint8 range 256");
    if (stringify<uint16>(parse<uint16>("0")) !== "0") throw new Error("uint16 boundary");
    if (stringify<uint16>(parse<uint16>("65535")) !== "65535") throw new Error("uint16 boundary");
    let rejected11 = false;
    try { parse<uint16>("-1"); } catch (e) { rejected11 = e.message.find("expected uint16") !== null; }
    if (!rejected11) throw new Error("uint16 range -1");
    let rejected12 = false;
    try { parse<uint16>("65536"); } catch (e) { rejected12 = e.message.find("expected uint16") !== null; }
    if (!rejected12) throw new Error("uint16 range 65536");
    if (stringify<uint32>(parse<uint32>("0")) !== "0") throw new Error("uint32 boundary");
    if (stringify<uint32>(parse<uint32>("4294967295")) !== "4294967295") throw new Error("uint32 boundary");
    let rejected13 = false;
    try { parse<uint32>("-1"); } catch (e) { rejected13 = e.message.find("expected uint32") !== null; }
    if (!rejected13) throw new Error("uint32 range -1");
    let rejected14 = false;
    try { parse<uint32>("4294967296"); } catch (e) { rejected14 = e.message.find("expected uint32") !== null; }
    if (!rejected14) throw new Error("uint32 range 4294967296");
    if (stringify<uint64>(parse<uint64>("0")) !== "0") throw new Error("uint64 boundary");
    if (stringify<uint64>(parse<uint64>("18446744073709551615")) !== "18446744073709551615") throw new Error("uint64 boundary");
    let rejected15 = false;
    try { parse<uint64>("-1"); } catch (e) { rejected15 = e.message.find("expected uint64") !== null; }
    if (!rejected15) throw new Error("uint64 range -1");
    let rejected16 = false;
    try { parse<uint64>("18446744073709551616"); } catch (e) { rejected16 = e.message.find("expected uint64") !== null; }
    if (!rejected16) throw new Error("uint64 range 18446744073709551616");
}

function floatingLimits(): void {
    if (stringify<float32>(parse<float32>("1.25e+2")) !== "125") throw new Error("exponent float32");
    if (stringify<float32>(parse<float32>("-0")) !== "-0") throw new Error("signed zero float32");
    let rejected17 = false;
    try { parse<float32>("1e999"); } catch (e) { rejected17 = e.message.find("expected float32") !== null; }
    if (!rejected17) throw new Error("float32 overflow");
    if (stringify<float64>(parse<float64>("1.25e+2")) !== "125") throw new Error("exponent float64");
    if (stringify<float64>(parse<float64>("-0")) !== "-0") throw new Error("signed zero float64");
    let rejected18 = false;
    try { parse<float64>("1e999"); } catch (e) { rejected18 = e.message.find("expected float64") !== null; }
    if (!rejected18) throw new Error("float64 overflow");
    for (const spelling of ["1e+308", "5e-324", "1.2345678901234567"]) {
        const value = parse<float64>(spelling);
        const written = stringify<float64>(value);
        if (written !== spelling || parse<float64>(written) !== value) throw new Error("float64 " + spelling);
    }
    let overflow = false;
    try { parse<float64>("1e309"); } catch (e) { overflow = e.message.find("expected float64") !== null; }
    if (!overflow) throw new Error("float64 1e309");
}

export function main(): void {
    signedLimits();
    unsignedLimits();
    floatingLimits();
    if (stringify<null>(parse<null>("null")) !== "null") throw new Error("null");
    if (stringify<boolean>(parse<boolean>("true")) !== "true") throw new Error("true");
}
