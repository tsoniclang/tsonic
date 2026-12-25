import { issueSYN05 } from "../../diagnostics/codes.js";
import { chargeExpression } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut } from "../../platform/core.js";
import { Children, type Completions } from "../events/events.js";
import { fieldValue } from "../tree/expression-data.js";
import { failure, reserved, word } from "../grammar/grammar.js";
import { memberNameRole, valueNameRole } from "../tokens/leaves.js";
import type { Scanner } from "../tokens/scan.js";
import { tokenColon, tokenComma, tokenRBrace } from "../tokens/terminals.js";

// The name of a field in a literal. True if it is the value too, as in `{ name }`, and false if the value follows.
// Null after a finding.
export function fieldName(scanner: mut<Scanner>, events: mut<Completions>, reports: mut<Reports>): boolean | null {
    if (!word(scanner.kind())) {
        failure(scanner, reports, "BindingName", "Record");
        return null;
    }
    const first = events.count();
    const name = scanner.span();
    const text = scanner.decodedName();
    const forbidden = reserved(scanner);
    if (!reports.admitNodes(chargeExpression, 2, name)) return null;
    events.text(memberNameRole, name, text);
    if (!scanner.scan(reports)) return null;
    if (scanner.kind().same(tokenColon)) return scanner.scan(reports) ? false : null;
    if (!scanner.kind().same(tokenComma) && !scanner.kind().same(tokenRBrace)) {
        failure(scanner, reports, "Colon", "Record");
        return null;
    }
    if (forbidden) {
        reports.report(Finding.expectedName(issueSYN05, name, null, "BindingName", scanner.raw(name)));
        return null;
    }
    if (!reports.admitNodes(chargeExpression, 1, name)) return null;
    events.text(valueNameRole, name, text);
    const data = fieldValue(new Children(events, first));
    events.close(data, name, first);
    return true;
}
