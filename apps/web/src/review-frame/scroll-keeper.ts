/** Where a reader was in a document, carried from one version to the next. */
export interface ScrollPosition {
  /** The id of the last element whose top is above the viewport's top edge. */
  readonly anchor: string | null;
  /** Pixels scrolled past that element's top. */
  readonly offset: number;
  /** Scroll position as a share of the scrollable height, for pages without ids. */
  readonly ratio: number;
}

/**
 * Runs inside the opaque artifact sandbox. Reports the reader's position to
 * the review frame while they scroll, restores a position carried over from
 * the previous version once the page has loaded, and then reports that the
 * document is ready to be shown. It posts only an id and numbers.
 *
 * This function is serialized into an inline script and must be self-contained.
 */
export function installScrollKeeper(restore: ScrollPosition | null): void {
  const root = document.documentElement;
  const position = (): ScrollPosition => {
    let best: {readonly id: string; readonly top: number} | null = null;
    for (const element of document.querySelectorAll("[id]")) {
      const box = element.getBoundingClientRect();
      // Unrendered elements (SVG symbols, hidden templates) report a zero box.
      if (box.width === 0 && box.height === 0) continue;
      const top = box.top;
      if (top > 8 || (best !== null && top <= best.top)) continue;
      const placement = getComputedStyle(element).position;
      if (placement === "fixed" || placement === "sticky") continue;
      best = {id: element.id.slice(0, 256), top};
    }
    const scrollable = root.scrollHeight - window.innerHeight;
    return {
      anchor: best?.id ?? null,
      offset: Math.round(-(best?.top ?? 0)),
      ratio: scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0,
    };
  };
  let timer = 0;
  window.addEventListener("scroll", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      window.parent.postMessage({type: "as-scroll", ...position()}, "*");
    }, 250);
  }, {passive: true});
  const place = (): void => {
    if (restore === null) return;
    const target = restore.anchor === null ? null : document.getElementById(restore.anchor);
    const scrollable = root.scrollHeight - window.innerHeight;
    // Authored pages often set smooth scrolling; the reader must not watch it.
    window.scrollTo({
      behavior: "instant",
      top: target === null
        ? restore.ratio * scrollable
        : target.getBoundingClientRect().top + window.scrollY + restore.offset,
    });
  };
  const settle = (): void => {
    place();
    // Web fonts and late layout move the anchor; place again once they settle.
    void document.fonts.ready.then(() => {
      window.requestAnimationFrame(() => {
        place();
        window.parent.postMessage({type: "as-document-ready"}, "*");
        window.parent.postMessage({type: "as-scroll", ...position()}, "*");
      });
      return undefined;
    });
  };
  if (document.readyState === "complete") settle();
  else window.addEventListener("load", settle, {once: true});
}

/** Return `html` with the scroll keeper appended to its body. */
export function withScrollKeeper(html: string, restore: ScrollPosition | null): string {
  const argument = JSON.stringify(restore).replaceAll("<", "\\u003c");
  return `${html}<script>(${installScrollKeeper.toString()})(${argument});</script>`;
}
