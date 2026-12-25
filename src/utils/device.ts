/** Computers keep an opened 3D view ready in the background, so coming back to it is instant. Phones free its memory. */
export const keepsViews = () => window.innerWidth >= 768 && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 4;
