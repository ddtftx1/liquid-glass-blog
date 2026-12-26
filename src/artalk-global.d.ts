export {};

declare global {
  interface Window {
    Artalk?: {
      init: (options: Record<string, unknown>) => unknown;
    };
  }
}
