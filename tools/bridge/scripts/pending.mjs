import { retirementArgument } from "./resources.mjs";

// An unpublished batch owns its members. Releasing a batch never calls a supplier under a table lock.
export const pending = `struct Pending {
    token: Token,
    cancel: fn(Token) -> Checked<()>,
}

struct Batch<const N: usize> {
    visible: Arc<std::sync::atomic::AtomicBool>,
    keys: [Option<Pending>; N],
    used: usize,
    dynamic: Vec<Pending>,
}

impl<const N: usize> Batch<N> {
    fn new() -> Self {
        Self {
            visible: Arc::new(std::sync::atomic::AtomicBool::new(false)),
            keys: [const { None }; N], used: 0, dynamic: Vec::new()
        }
    }

    fn insert<T>(&mut self, table: &Owners<T>, value: T, cancel: fn(Token) -> Checked<()>) -> Checked<Token> {
        if N == 0 { self.dynamic.try_reserve(1).map_err(|_| INTERNAL)?; }
        else if self.used >= N { return Err(INTERNAL); }
        let token = table.place(value, Some(self.visible.clone()))?;
        let key = Pending { token, cancel };
        if N == 0 { self.dynamic.push(key); }
        else {
            self.keys[self.used] = Some(key);
            self.used += 1;
        }
        Ok(token)
    }

    fn commit(self) {
        self.visible.store(true, Ordering::Release);
    }

    fn abandon(&mut self) -> Checked<()> {
        let mut failed = false;
        if self.visible.load(Ordering::Acquire) { return Ok(()); }
        let fixed = self.keys[..self.used].iter_mut().rev().filter_map(Option::take);
        for entry in fixed.chain(self.dynamic.drain(..).rev()) {
            let outcome = protect(|| (entry.cancel)(entry.token).map(|_| 0));
            if outcome != 0 { failed = true; }
        }
        if failed { Err(INTERNAL) } else { Ok(()) }
    }
}

impl<const N: usize> Drop for Batch<N> {
    fn drop(&mut self) {
        // During an unwind the outer protection already returns the internal failure.
        if self.abandon().is_err() && !std::thread::panicking() {
            panic!("Failed to abandon an unpublished service result");
        }
    }
}`;

export function cancel(owner, operations) {
    const row = operations.find(item => item.key === owner.retire);
    const call = row.call + "(" + retirementArgument(owner, row.inputs[0].rust, "value") + ")";
    return [
        "fn cancel_" + owner.index + "(token: Token) -> Checked<()> {",
        "    let value = " + owner.table + ".remove(token, false)?;",
        "    " + (row.fails ? call + ".map_err(|_| INTERNAL)" : call + ";\n    Ok(())"),
        "}",
    ].join("\n");
}

// Zero means no owners. A null bound needs variable rollback storage.
export function ownerCount(type) {
    if (type.kind === "resource") {
        return 1;
    }
    if (type.item) {
        const count = ownerCount(type.item);
        if (type.kind === "list") {
            return count === 0 ? 0 : null;
        }
        if (type.kind === "fixed" && count !== null) {
            return type.extent * count;
        }
        return count;
    }
    const parts = type.fields ?? type.cases;
    if (!parts) {
        return 0;
    }
    let total = 0;
    for (const { value } of parts) {
        const count = value ? ownerCount(value) : 0;
        if (count === null) {
            return null;
        }
        total = type.cases ? Math.max(total, count) : total + count;
    }
    return total;
}
