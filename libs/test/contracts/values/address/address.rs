pub fn expose(p: *mut u8) -> u64 {
    p.expose_provenance() as u64
}
