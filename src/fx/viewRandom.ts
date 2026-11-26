let state = (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
if (state === 0) state = 0x9e3779b9;

export function viewRandom(): number {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) / 0x100000000;
}