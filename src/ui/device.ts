export function isTouchDevice(): boolean {
  try {
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const touchPoints = navigator.maxTouchPoints > 0 && !window.matchMedia('(hover: hover)').matches;
    return coarsePointer || touchPoints;
  } catch {
    return false;
  }
}