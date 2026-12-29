use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::sync::LazyLock;

// One standard-library random state initializes the seed for the entire process.
pub fn process_seed() -> u64 {
    static SEED: LazyLock<u64> = LazyLock::new(|| RandomState::new().build_hasher().finish());
    *SEED
}

#[inline]
pub fn unit_word(text: &str, offset: u32) -> u32 {
    let tail = text.as_bytes().get(offset as usize..).unwrap_or_default();
    let mut word = [0; 4];
    let n = tail.len().min(word.len());
    word[..n].copy_from_slice(&tail[..n]);
    u32::from_le_bytes(word)
}
