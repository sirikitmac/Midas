/**
 * Subtle tactile haptic feedback helper using the Web Vibration API.
 * Gracefully no-ops on desktop browsers or when reduced motion is enabled.
 */
export type HapticPattern = "light" | "medium" | "success" | "error";

const PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 10,
  medium: 18,
  success: [14, 38, 24],
  error: [24, 30, 24],
};

export function triggerHaptic(pattern: HapticPattern = "light"): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  if (typeof navigator.vibrate !== "function") return;
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Ignore vibration errors in restricted iframe sandboxes
  }
}
