/** Picture of the 3D view on screen, if one is open. Registered by the view itself. */
let take: (() => string) | null = null;

export const setSnapshot = (f: (() => string) | null) => {
  take = f;
};

export function takeSnapshot(): string | null {
  try {
    return take ? take() : null;
  } catch {
    return null;
  }
}
