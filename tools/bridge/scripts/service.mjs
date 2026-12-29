export function exported(symbol, signature, body) {
    return [
        "// SAFETY: the checked plan assigns this versioned symbol exactly once in the service.",
        '#[unsafe(export_name = "' + symbol + '")]',
        'extern "system" fn ' + signature + " -> u32 {",
        "    protect(|| {",
        ...body.map(line => "        " + line),
        "    })",
        "}",
    ].join("\n");
}

const ranges = `use std::sync::Mutex;

const BAD: u32 = 3;
const INTERNAL: u32 = 4;
type Checked<T> = Result<T, u32>;

fn protect(call: impl FnOnce() -> Checked<u32>) -> u32 {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(call)) {
        Ok(result) => result.unwrap_or_else(|status| status),
        Err(payload) => {
            // A foreign panic payload's destructor can also panic during unwinding.
            if let Err(nested) = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| drop(payload))) {
                std::mem::forget(nested);
            }
            INTERNAL
        }
    }
}

fn bounds(address: usize, count: u64) -> Checked<std::ops::Range<usize>> {
    let bytes = usize::try_from(count).map_err(|_| BAD)?;
    if bytes > isize::MAX as usize || (bytes != 0 && address == 0) { return Err(BAD); }
    Ok(address..address.checked_add(bytes).ok_or(BAD)?)
}

fn separate(left: std::ops::Range<usize>, right: std::ops::Range<usize>) -> Checked<()> {
    if !left.is_empty() && !right.is_empty() && left.start < right.end && right.start < left.end {
        return Err(BAD);
    }
    Ok(())
}

fn transfer<const N: usize, const M: usize>(
    reads: [(*const u8, u64); N], writes: [(*mut u8, u64); M], target: *mut u8, count: u64,
    call: impl FnOnce([&[u8]; N], [&mut [u8]; M], &mut [u8]) -> Checked<u32>,
) -> Checked<u32> {
    let exclusive = writes.iter().copied().chain(std::iter::once((target, count)));
    for (index, (ptr, bytes)) in exclusive.enumerate() {
        let range = bounds(ptr.addr(), bytes)?;
        for (src, size) in reads {
            separate(range.clone(), bounds(src.addr(), size)?)?;
        }
        for (dest, size) in &writes[..index] {
            separate(range.clone(), bounds(dest.addr(), *size)?)?;
        }
    }
    let inputs = reads.map(|(ptr, size)| -> &[u8] {
        if size == 0 { return &[]; }
        // SAFETY: the importer holds one initialized, stable readable allocation per span through
        // return. The checked nonzero length fits isize and the range is disjoint from output.
        unsafe { std::slice::from_raw_parts(ptr, size as usize) }
    });
    let writable = |(ptr, size): (*mut u8, u64)| -> &mut [u8] {
        if size == 0 { return &mut []; }
        // SAFETY: the importer holds one stable initialized allocation for each exclusive range
        // through return. All nonempty lengths fit isize. Each write is disjoint from every read
        // and every other write. Each range is borrowed once and no borrow escapes the call.
        unsafe { std::slice::from_raw_parts_mut(ptr, size as usize) }
    };
    call(inputs, writes.map(writable), writable((target, count)))
}
`;

const tickets = `struct Slot {
    turn: u64,
    bytes: Option<Vec<u8>>,
    owners: Option<TicketOwners>,
}

static TICKETS: Mutex<Vec<Slot>> = Mutex::new(Vec::new());

fn publish(output: &mut [u8], bytes: Vec<u8>, status: u32) -> Checked<u32> {
    offer(output, bytes, status, None)
}

fn offer(output: &mut [u8], bytes: Vec<u8>, status: u32, owners: Option<TicketOwners>) -> Checked<u32> {
    let count = u64::try_from(bytes.len()).map_err(|_| INTERNAL)?;
    let mut table = TICKETS.lock().map_err(|_| INTERNAL)?;
    let index = match table.iter().position(|row| row.bytes.is_none() && row.owners.is_none() && row.turn < u64::MAX) {
        Some(index) => index,
        None => {
            table.try_reserve(1).map_err(|_| INTERNAL)?;
            table.push(Slot { turn: 0, bytes: None, owners: None });
            table.len() - 1
        }
    };
    let slot = u64::try_from(index).map_err(|_| INTERNAL)?.checked_add(1).ok_or(INTERNAL)?;
    let row = &mut table[index];
    let turn = row.turn.checked_add(1).ok_or(INTERNAL)?;
    let fields = output.get_mut(..24).ok_or(INTERNAL)?;
    fields[..8].copy_from_slice(&slot.to_le_bytes());
    fields[8..16].copy_from_slice(&turn.to_le_bytes());
    fields[16..].copy_from_slice(&count.to_le_bytes());
    row.turn = turn;
    row.owners = owners;
    row.bytes = Some(bytes);
    Ok(status)
}

fn access<T>(slot: u64, turn: u64, use_slot: impl FnOnce(&mut Slot) -> Checked<T>) -> Checked<T> {
    let index = usize::try_from(slot.checked_sub(1).ok_or(BAD)?).map_err(|_| BAD)?;
    let mut table = TICKETS.lock().map_err(|_| INTERNAL)?;
    let row = table.get_mut(index).ok_or(BAD)?;
    if turn != row.turn { return Err(BAD); }
    if row.bytes.is_none() && row.owners.is_none() { return Err(BAD); }
    use_slot(row)
}

fn claim(slot: u64, turn: u64, length: usize) -> Checked<Vec<u8>> {
    access(slot, turn, |row| {
        if row.bytes.as_ref().map(Vec::len) != Some(length) { return Err(BAD); }
        row.bytes.take().ok_or(BAD)
    })
}

fn abandon(slot: u64, turn: u64) -> Checked<Option<TicketOwners>> {
    access(slot, turn, |row| {
        row.bytes = None;
        Ok(row.owners.take())
    })
}`;

export function service({ take, release, finish }, guarded) {
    const consume = exported(take, "take(slot: u64, turn: u64, target: *mut u8, count: u64)", [
        "transfer([], [], target, count, |[], [], output| {",
        "    let bytes = claim(slot, turn, output.len())?;",
        "    output.copy_from_slice(&bytes);",
        "    Ok(0)",
        "})",
    ]);
    const abandon = exported(release, "release(slot: u64, turn: u64)", [
        guarded ? "if let Some(mut batch) = abandon(slot, turn)? { batch.abandon()?; }" : "abandon(slot, turn)?;",
        "Ok(0)",
    ]);
    const complete = guarded
        ? exported(finish, "finish(slot: u64, turn: u64)", [
              "let batch = access(slot, turn, |row| {",
              "    if row.bytes.is_some() { return Err(BAD); }",
              "    row.owners.take().ok_or(BAD)",
              "})?;",
              "batch.commit();",
              "Ok(0)",
          ])
        : "";
    const storage = guarded ? "type TicketOwners = Batch<0>;" : "type TicketOwners = ();";
    return [ranges, storage, tickets, consume, abandon, complete].join("\n\n");
}

export const append = `fn append(bytes: &mut Vec<u8>, value: &[u8]) -> Checked<()> {
    let additional = value.len().checked_add(8).ok_or(INTERNAL)?;
    bytes.try_reserve(additional).map_err(|_| INTERNAL)?;
    bytes.extend_from_slice(&u64::try_from(value.len()).map_err(|_| INTERNAL)?.to_le_bytes());
    bytes.extend_from_slice(value);
    Ok(())
}`;

export function failure(info) {
    const arms = info.names.map((name, i) => '            "' + name + '" => ' + i + "u32,");
    return [
        "fn failure(output: &mut [u8], error: tsonic_runtime::Failure) -> Checked<u32> {",
        "    use tsonic_runtime::fault::NativeCode;",
        "    let (kind, code) = match error.host_failure() {",
        "        None => (u32::MAX, NativeCode::Absent),",
        "        Some((kind, code)) => (match kind {",
        ...arms,
        "            _ => return Err(INTERNAL),",
        "        }, code),",
        "    };",
        "    let mut bytes = kind.to_le_bytes().to_vec();",
        "    match code {",
        "        NativeCode::Absent => bytes.extend_from_slice(&" + info.absent + "u32.to_le_bytes()),",
        "        NativeCode::Number(value) => {",
        "            bytes.extend_from_slice(&" + info.number + "u32.to_le_bytes());",
        "            bytes.extend_from_slice(&value.to_le_bytes());",
        "        }",
        "        NativeCode::Text(value) => {",
        "            bytes.extend_from_slice(&" + info.text + "u32.to_le_bytes());",
        "            append(&mut bytes, value.as_bytes())?;",
        "        }",
        "    }",
        "    append(&mut bytes, error.message().as_str().as_bytes())?;",
        "    append(&mut bytes, error.place().as_bytes())?;",
        "    publish(output, bytes, 2)",
        "}",
    ].join("\n");
}
