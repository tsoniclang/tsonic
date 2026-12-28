import { Buffer } from "buffer";
import { keep } from "../events/kept.mjs";
import { coded, onLastRelease } from "../events/transport.mjs";

export function withServerCallbacks(select, negotiate, create) {
    const sni = select === null ? null : keep(select);
    const alpn = negotiate === null ? null : keep(negotiate);
    try {
        const server = create(sni, alpn);
        if (sni) onLastRelease(server, sni.end);
        if (alpn) onLastRelease(server, alpn.end);
        return server;
    } catch (error) {
        sni?.end();
        alpn?.end();
        throw coded(error);
    }
}

function copyPfx(pfx) {
    if (pfx == null) return null;
    if (typeof pfx === "string") return pfx;
    return Buffer.from(pfx);
}

export function buildServerOptions(fields, select, negotiate) {
    const { pfx, requestCert, rejectUnauthorized, ticketKeys, alpnProtocols } = fields;
    const options = buildContextOptions(fields, pfx);
    if (requestCert != null) options.requestCert = requestCert;
    if (rejectUnauthorized != null) options.rejectUnauthorized = rejectUnauthorized;
    if (ticketKeys != null) options.ticketKeys = Buffer.from(ticketKeys);
    if (alpnProtocols != null) options.ALPNProtocols = alpnProtocols.slice();
    if (select !== null) {
        options.SNICallback = (name, done) => {
            let context;
            try { context = select(name); }
            catch (error) { done(coded(error)); return; }
            done(null, context ?? undefined);
        };
    }
    if (negotiate !== null) {
        options.ALPNCallback = ({ servername, protocols }) => negotiate(servername ?? "", protocols) ?? undefined;
    }
    return options;
}

export function buildConnectOptions(fields, pfx, alpnProtocols) {
    const { host, port, servername, rejectUnauthorized } = fields;
    const options = buildContextOptions(fields, pfx);
    options.host = host;
    options.port = port;
    if (servername != null) options.servername = servername;
    if (rejectUnauthorized != null) options.rejectUnauthorized = rejectUnauthorized;
    if (alpnProtocols != null) options.ALPNProtocols = alpnProtocols.slice();
    return options;
}

export function buildContextOptions(fields, pfx) {
    const { key, cert, ca, passphrase, ciphers, sigalgs, ecdhCurve, secureProtocol, minVersion, maxVersion } = fields;
    const options = {};
    if (key != null) options.key = key;
    if (cert != null) options.cert = cert;
    const copiedPfx = copyPfx(pfx);
    if (copiedPfx != null) options.pfx = copiedPfx;
    if (ca != null) options.ca = ca;
    if (passphrase != null) options.passphrase = passphrase;
    if (ciphers != null) options.ciphers = ciphers;
    if (sigalgs != null) options.sigalgs = sigalgs;
    if (ecdhCurve != null) options.ecdhCurve = ecdhCurve;
    if (secureProtocol != null) options.secureProtocol = secureProtocol;
    if (minVersion != null) options.minVersion = minVersion;
    if (maxVersion != null) options.maxVersion = maxVersion;
    return options;
}
