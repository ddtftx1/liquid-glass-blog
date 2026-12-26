/** 预加载图片（decode 级），带超时。避免壁纸淡入时闪白。 */
export function preload(url: string, timeout = 6000): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = img.onerror = null;
      if (ok) resolve();
      else reject(new Error("preload_failed"));
    };
    const timer = window.setTimeout(() => finish(false), timeout);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.decoding = "async";
    img.src = url;
  });
}
