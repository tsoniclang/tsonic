import { camelCase, pascalCase } from "@base/text/name-style";
import { numberAt, rowOf } from "@base/text/scalar-rows";

// Package instance reserved by the command for assembly descriptions.
export const assemblyInstance = "net11.0";

export const invalidIdentifierUnit: uint32 = 0;
export const identifierStart: uint32 = 1;
const continuationOnly: uint32 = 2;

// C# keywords and contextual keywords, https://learn.microsoft.com/dotnet/csharp/language-reference/keywords/
export function className(module: string): string {
    const name = valueName(module);
    const types = " closed extension file record required scoped ";
    return types.contains(" " + name + " ") ? "@" + name : name;
}

export function valueName(module: string): string {
    let name = "";
    for (const character of module) {
        const code = character.code;
        const kind = identifierKind(code);
        if (name.isEmpty() && kind === continuationOnly) {
            name = "_";
        }
        name += kind === invalidIdentifierUnit ? "_" : (fromCode(code) ?? "_");
    }
    if (name.isEmpty()) {
        throw new Error("Missing native module name");
    }
    const words =
        " abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while __arglist __makeref __reftype __refvalue ";
    return words.contains(" " + name + " ") ? "@" + name : name;
}

// Roslyn SyntaxFacts, verified at preparation in scripts/target.mjs.
// One base-36 code unit and a kind per transition. 1 starts, 2 only continues.
const identifierRows: string =
    "00000001c2001m0001t1002j0002n1002o0002p1003f0004q1004r0004t2004u000511005200056100570005c1005z000601006v0006w100jm000jq100k2000kg100kl000ks100kt000ku100kv000lc200og100ol000om100oo000oq100ou000ov100ow000p2100p3000p4100p7000p8100p9000pa100pu000pv100s6000s7100w2000w3200w8000wa1010w0010x1011z0012110122001281013d0013l2014u0014v2014w0014x2014z001502015200153201540015c10163001671016b0016o2016u001742017f0017g2017h0017k1018r2019m0019q1019s2019t101ck001cl101cm201cu001cv201d1101d3201d5001d6201da101dc201dm101dp001dr101ds001e7201e8101e9201ea101f4201fv001fx101ie201ip101iq001j4201je101kb201kk101km001kq101kr001kt201ku001kw101li201lm101ln201lw101lx201m0101m1201m6001mo101nd201ng001nk101nv001o0101oo001op101ov001ow201oy001p3201pc101qi201s4101tm201tp101tq201u8101u9201ug101uq201us001uu201v4001v5101vl201vo001vp101vx001vz101w1001w3101wp001wq101wx001wy101wz001x2101x6001x8201x9101xa201xh001xj201xl001xn201xq101xr001xz201y0001y4101y6001y7101ya201yc001ye201yo101yq001z0101z1001z2201z3001z5201z8001z9101zf001zj101zl001zn102090020a1020h0020i1020k0020l1020n0020o1020q0020s2020t0020u2020z0021320215002172021a0021d2021e0021l1021p0021q1021r0021y2022a1022d2022e0022p2022s0022t102320023310236002371023t0023u102410024210244002451024a0024c2024d1024e2024m0024n2024q0024r2024u0024w1024x0025c1025e2025g0025i2025s002611026220268002692026c0026d1026l0026n1026p0026r1027d0027e1027l0027m1027o0027p1027u0027w2027x1027y2028500287202890028b2028e0028l2028o0028s1028u0028v1028y20290002922029c0029d1029e0029u2029v1029w0029x102a3002a6102a9002aa102ae002ah102aj002ak102al002am102ao002ar102at002aw102az002b2102be002bi202bn002bq202bt002bu202by002c0102c1002c7202c8002cm202cw002dc202dh102dp002dq102dt002du102eh002ei102ey002f0202f1102f2202f9002fa202fd002fe202fi002fp202fr002fs102fv002fx102fy002g0102g2202g4002g6202gg002gw102gx202h0002h1102h9002ha102hd002he102i1002i2102ic002id102ii002ik202il102im202it002iu202ix002iy202j2002j9202jb002jh102jj002jk102jm202jo002jq202k0002k1102k3202k4002kg202kk102kt002ku102kx002ky102m3202m5102m6202md002me202mh002mi202mm102mn002ms102mv202mw002n3102n6202n8002na202nk002nu102o0002o1202o4002o5102on002oq102pe002pf102po002pp102pq002ps102pz002q2202q3002q7202qd002qe202qf002qg202qo002qu202r4002r6202r8002rl102sx202sy102t0202t7002tc102tj202tr002ts202u2002v5102v7002v8102v9002va102vf002vg102w4002w5102w6002w7102wh202wi102wk202wt102wu002ww102x1002x2102x3002x4202xb002xc202xm002xo102xs002yo102yp002zc202ze002zk202zu00305203060030720308003092030a0030e2030g1030o0030p1031p0031t2032d0032e2032g1032l2032w0032x2033x00346203470035s1036z2037j1037k2037u00380103862038a1038e2038h1038i2038l1038n2038u1038x203911039e2039q1039r203a6003a8103ba003bb103bc003bh103bi003bk103cr003cs103m1003m2103m6003m8103mf003mg103mh003mi103mm003mo103nt003nu103ny003o0103ox003oy103p2003p4103pb003pc103pd003pe103pi003pk103pz003q0103rl003rm103rq003rs103tn003tp203ts003uo103v4003vk103xy003y0103y6003y9104fh004fj104g0004g1104gr004gw104iz004j2104jd004jk104k2204k6004kf104ky204l1004lc104lu204lw004m8104ml004mm104mp004mq204ms004n4104ok204pg004pj104pk004po104pp204pq004ps204q2004qz204re004rk104u1004u8104ud204uf104vd204ve104vf004vk104xi004xs104yn004yo204z0004z4204zg004zq205001050u0050w105110051c1052k0052o1053e0053k2053u0054w1055j2055o0055s105792057j0057k2058d0058f2058q0058w205960059j1059k0059s205a6005a7205an005c0205c5105dg205dx105e5005e8205ei005ez205f8005fk205fn105gh205gu105gw205h6105ie205is005j4105k4205ko005kw205l6005l9105lc205lm105mm005mo105mz005n4105ob005od105og005ow205oz005p0205pl105pp205pq105pw205px105pz205q2105q3005q8105vk205xc10652006541065a0065c1066e0066g1066m0066o1066w0066x1066y0066z106700067110672006731067y006801069h0069i1069p0069q1069r0069u1069x0069y106a5006a8106ac006ae106ak006ao106b1006b6106b9006ba106bh006bv206c0006cq206cv006db206dd006dw206dx006e8206ed006ee206eo006ep106eq006f3106f4006fk106fx006hc206hp006ht206hu006hx206i9006iq106ir006iv106iw006iy106j8006j9106ja006jd106ji006jo106jp006jq106jr006js106jt006ju106jy006jz106ka006kc106kg006kl106kq006ku106kv006lc106mh008ow108v9008vf108vj208vm108vo008w0108x2008x3108x4008x9108xa008xc108yw008z3108z4008zj208zk109070090g1090n0090o1090v0090w10913009141091b0091c1091j0091k1091r0091s1091z009201092700928209340094f1094g009hh109hk009i9109ii209io009ip109iu009iw109j1009j5109lj009ll209ln009lp109ls009lt109ob009oc109og009ol109ps009pt109sf009sw109ts009v4109vk00a9s10fcw00feo10wi500wk010wla00wlc10wst00wsw10wtc20wtm10wto00wu810wvj20wvk00wvo20wvy00wvz10wwu20www10wz420wz600x0710x0g00x0i10x3d00x3f10x5a00x5c10x5e00x5f10x5g00x5h10x5p00x6a10x6q20x6r10x6u20x6v10x6z20x7010x7n20x7s00x7w20x7x00x8g10x9w00xa820xaa10xbo20xc600xcg20xcq00xcw20xde10xdk00xdn10xdo00xdp10xdr20xe210xeu20xf200xf410xfr20xg400xgg10xh900xhc20xhg10xir20xj500xjj10xjk20xju00xk010xk520xk610xkg20xkq10xkv00xkw10xm120xmf00xmo10xmr20xms10xn020xn200xn420xne00xnk10xo700xoa10xob20xoe10xps20xpt10xpu20xpx10xpz20xq110xq620xq810xq920xqa10xqb00xqz10xr200xr410xrf20xrk00xrm10xrp20xrr00xs110xs700xs910xsf00xsh10xsn00xsw10xt300xt410xtb00xtc10xuj00xuk10xuy00xv410xyb20xyj00xyk20xym00xyo20xyy00xz4116lg016ls116mf016mj116nw01d6o11dgu01dgw11dju01dkw11dl301dlf11dlk01dlp11dlq21dlr11dm101dm211dmf01dmg11dml01dmm11dmn01dmo11dmq01dmr11dmt01dmu11dpu01dqr11e0u01e1c11e3401e3611e4o01e5s11e6401e6821e6o01e7421e7k01e7n21e7p01e8d21e8g01e9c11e9h01e9i11ed901edb21edc01eds21ee201ee911eez01ef321ef401ef511efv01eg611ein01eiq11eiw01eiy11ej401ej611ejc01eje11ejh01ek921ekc0";

export function identifierKind(code: uint32): uint32 {
    if (code > 0xffff) {
        return invalidIdentifierUnit;
    }
    const row = rowOf(identifierRows, 5, code);
    return row === null ? invalidIdentifierUnit : numberAt(identifierRows, row + 4, 1);
}

// Never print an unvalidated metadata spelling as C# syntax.
export function identifier(name: string): boolean {
    let first = true;
    for (const character of name) {
        const code = character.code;
        const kind = identifierKind(code);
        if (kind === invalidIdentifierUnit || (first && kind !== identifierStart)) {
            return false;
        }
        first = false;
    }
    return !first;
}

export function qualified(name: string): string | null {
    let pieces: string[] = [];
    for (const part of name.replaceAll("+", ".").split(".")) {
        if (!identifier(part)) {
            return null;
        }
        pieces.push("@" + part);
    }
    return pieces.join(".");
}

// The CLR name of each linked class by its external id, and which of them implement IDisposable. A struct with an end stays inline.
export class Declarations {
    private names: Map<string, string>;
    private disposables: Set<string>;
    private values: Set<string>;
    constructor() {
        this.names = new Map<string, string>();
        this.disposables = new Set<string>();
        this.values = new Set<string>();
    }
    get(key: string): string | null {
        return this.names.get(key);
    }
    containsKey(key: string): boolean {
        return this.names.containsKey(key);
    }
    set(this: mut<Declarations>, key: string, name: string): void {
        this.names.set(key, name);
    }
    markDisposable(this: mut<Declarations>, key: string, value: boolean): void {
        this.disposables.insert(key);
        if (value) {
            this.values.insert(key);
        }
    }
    disposable(key: string): boolean {
        return this.disposables.contains(key);
    }
    value(key: string): boolean {
        return this.values.contains(key);
    }
}

export function title(name: string, style: boolean): string {
    if (!style) {
        return name;
    }
    const converted = pascalCase(name);
    return converted.isEmpty() ? name : converted;
}

export function localSpelling(name: string, style: boolean): string {
    if (!style) {
        return valueName(name);
    }
    const converted = camelCase(name);
    return valueName(converted.isEmpty() ? name : converted);
}

export function fieldSpelling(name: string, style: boolean): string {
    if (!style) {
        return valueName(name);
    }
    const converted = camelCase(name);
    if (converted.isEmpty()) {
        return valueName(name);
    }
    return valueName(converted.startsWith("_") ? converted : "_" + converted);
}
