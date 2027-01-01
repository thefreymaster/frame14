import { useLayoutEffect, type RefObject } from "react";
import { fitCards } from "../lib/fitCards";
import { packCards } from "../lib/packCards";

/** Row height of a packed grid; give the grid `grid-auto-rows` of this. */
export const PACKED_ROW_PX = 2;

/**
 * A grid that must fit a height (0.171.0, /home where it doesn't scroll):
 * `frame` is the element the grid is held inside — it may take the height
 * from its own top to the frame's bottom padding, less whatever is above it —,
 * and `box` finds the part of a child that is cut short when it must be —
 * its card — or nothing for a child that is left whole.
 */
export type GridFit = {
  frame: RefObject<HTMLElement | null>;
  box: (item: HTMLElement) => HTMLElement | null;
  /**
   * The child's foot: an element holding the one button that opens the child
   * out whole. Shown over the end of a cut box — the box's content stops
   * under a row, and the foot closes it with the button, a full row to tap,
   * saying what is hidden ("+3 more") — or over all of one folded to its
   * header.
   */
  foot: (item: HTMLElement) => HTMLElement | null;
  /** How tall that button is along a cut box's end, in px. */
  row: () => number;
};

/** Where a card can be cut: under one of these. Not counted in "+N more" when `="block"`. */
const FIT_ROW = "[data-fit-row]";

/** The top of `el` from the top of `box`'s padding box, in layout pixels. */
function topWithin(el: HTMLElement, box: HTMLElement): number {
  let y = 0;
  for (
    let node: HTMLElement | null = el;
    node && node !== box;
    node = node.offsetParent as HTMLElement | null
  )
    y += node.offsetTop;
  return y;
}

type Stop = { height: number; more: string; folded?: boolean };
type Row = { el: HTMLElement; bottom: number; counted: boolean };

// Cut off, not merely hidden: `clip` can't be scrolled, where a box that is
// `hidden` scrolls to whatever takes the focus inside it — a tile under the
// cut would pull the card's content up over its header.
const CUT_OVERFLOW =
  typeof CSS !== "undefined" && CSS.supports("overflow", "clip")
    ? "clip"
    : "hidden";

/**
 * The heights a card can take, shortest first, the last its whole: its
 * header alone (as a collapsed card looks), then down to under each row of
 * its content — each with room under it for the child's foot: half the
 * card's padding, to stand off the row, and the button's row (`row`: a
 * finger's height, 0.171.1 — the card's padding alone before, a caption's).
 */
function stopsOf(
  box: HTMLElement,
  row: number,
): {
  stops: Stop[];
  rows: Row[];
  /** How tall the foot is under a cut. */
  foot: number;
  /** What a stop's height holds besides the content down to its row. */
  under: number;
} {
  const edges = box.offsetHeight - box.clientHeight;
  // Whatever it is cut to now, its content is all there to be measured.
  const whole = box.scrollHeight + edges;
  const body = box.querySelector<HTMLElement>(".chakra-card__body");
  const pad = body ? parseFloat(getComputedStyle(body).paddingBottom) || 0 : 0;
  const closing = pad / 2 + row;
  const rows: Row[] = Array.from(box.querySelectorAll<HTMLElement>(FIT_ROW))
    .filter((row) => row.offsetHeight > 0)
    .map((row) => ({
      el: row,
      bottom: topWithin(row, box) + row.offsetHeight,
      counted: row.dataset.fitRow !== "block",
    }));
  const more = (below: number) => {
    const hidden = rows.filter((row) => row.bottom > below + 1);
    const counted = hidden.filter((row) => row.counted).length;
    return counted > 0 ? `+${counted} more` : hidden.length > 0 ? "More" : "";
  };
  const stops: Stop[] = [];
  const header = box.querySelector<HTMLElement>(".chakra-card__header");
  if (header && body) {
    const bottom = topWithin(header, box) + header.offsetHeight;
    stops.push({ height: bottom + pad + edges, more: "", folded: true });
  }
  for (const bottom of new Set(rows.map((row) => row.bottom))) {
    stops.push({ height: bottom + closing + edges, more: more(bottom) });
  }
  // Shortest first, a pixel or two apart counting as one, and none as tall
  // as the whole card.
  const sorted = stops
    .filter((stop) => stop.height < whole - 2)
    .sort((a, b) => a.height - b.height)
    .filter((stop, i, all) => i === 0 || stop.height - all[i - 1].height > 2);
  return {
    stops: [...sorted, { height: whole, more: "" }],
    rows,
    foot: closing,
    under: closing + edges,
  };
}

/**
 * Cuts a card to `stop`, or lets it be whole again. The rows under the cut
 * are made inert as well as unseen — not in the tab order, nor read out —
 * and the child's foot is shown, with its button to the whole card: over the
 * end of a cut box, saying what is hidden, or over all of a folded one.
 */
function cut(
  item: HTMLElement,
  box: HTMLElement,
  foot: HTMLElement | null,
  stop: Stop | null,
  rows: Row[] = [],
  closing = 0,
  under = 0,
) {
  const max = stop ? `${stop.height}px` : "";
  if (box.style.maxHeight !== max) box.style.maxHeight = max;
  const overflow = stop ? CUT_OVERFLOW : "";
  if (box.style.overflow !== overflow) box.style.overflow = overflow;
  for (const row of rows) {
    const hidden =
      stop != null && (stop.folded || row.bottom > stop.height - under + 1);
    if (row.el.inert !== hidden) row.el.inert = hidden;
  }
  if (stop) {
    const how = stop.folded ? "header" : "";
    if (item.dataset.fitCut !== how) item.dataset.fitCut = how;
  } else {
    delete item.dataset.fitCut;
  }
  if (!foot) return;
  if (foot.hidden !== (stop == null)) foot.hidden = stop == null;
  const height = stop && !stop.folded ? `${closing}px` : "";
  if (foot.style.height !== height) foot.style.height = height;
  const button = foot.firstElementChild;
  const words = stop && !stop.folded ? stop.more : "";
  if (button && button.textContent !== words) button.textContent = words;
}

/**
 * Packs a CSS grid's children under each other like a masonry layout, so a
 * short card isn't followed by the empty height of the tallest card in its
 * row — with each card's column fixed by its place in the order
 * (lib/packCards), so a card changing height moves only the cards under it.
 *
 * The grid's rows are PACKED_ROW_PX tall (`grid-auto-rows`, `row-gap: 0`,
 * `align-items: start`), and each child carries `data-span`, the columns it
 * spans (its own `grid-column-end: span n`). Each child is measured — its
 * height plus one column gap, so items stand apart vertically as they do
 * across — and placed: `grid-column-start` and `grid-row` (where it starts
 * and the rows it spans), written straight to the DOM, since it changes
 * nothing React renders. A child with no height (display: none — a card with
 * nothing to show) takes no place. Every child is placed again whenever any
 * of them resizes — data arriving, a section collapsing, text re-flowing.
 *
 * With `fit`, the grid is also held to the room left in its frame below its
 * top (what stands above it, and changes size, packs it again): each child's box
 * is read for the heights it can be cut to (stopsOf: under a `data-fit-row`
 * of its content, or to its header), lib/fitCards picks one each so no
 * column runs past the frame, and the box is cut to it — a `max-height` and
 * no overflow, with `data-fit-cut` on the child (`="header"` when it is
 * folded to its header alone, which shows a card's `data-fit-folded` words),
 * the rows under the cut inert, and the child's foot shown, whose button
 * says what is hidden ("+3 more") and opens the card out whole. Nothing React renders changes there either: a cut card
 * still holds all of its content, so what it would take whole can always be
 * measured (its scrollHeight), and a card that has room again gets it back.
 *
 * Packed again whenever `key` changes — the caller's word for the set, order
 * and widths of the children, and whether the board is being arranged — and
 * when `columns` or a part of `fit` does, or `fit` comes or goes. The
 * functions in `fit` should be stable (module-level, or memoised): a new one
 * packs the grid again. (A caller's dependency list, until 0.189.3, kept the
 * React Compiler off the hook: it compiles only an effect whose list it can
 * read.)
 */
export function usePackedGrid(
  ref: RefObject<HTMLElement | null>,
  columns: number,
  key: string,
  fit?: GridFit,
) {
  // Read out of `fit` so the effect depends on its parts, not on whether the
  // caller's object is a new one each render.
  const frameRef = fit?.frame;
  const boxOf = fit?.box;
  const footOf = fit?.foot;
  const rowOf = fit?.row;
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const gapPx = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const items = Array.from(grid.children) as HTMLElement[];
    const frame = frameRef?.current ?? null;
    const rowsOf = (height: number) =>
      Math.ceil((height + gapPx) / PACKED_ROW_PX);
    const place = (el: HTMLElement, column: string, row: string) => {
      if (el.style.gridColumnStart !== column) el.style.gridColumnStart = column;
      if (el.style.gridRow !== row) el.style.gridRow = row;
    };
    // What a resize of means the grid is to be packed again: every child, and
    // with `fit` the frame and the parts of each box — which go on changing
    // size inside a box that is cut and so doesn't.
    const watched = new Set<Element>();
    const observer = new ResizeObserver(() => pack());
    const watch = (el: Element) => {
      if (watched.has(el)) return;
      watched.add(el);
      observer.observe(el);
    };

    const pack = () => {
      const measured = items.map((el) => {
        // Layout height, not getBoundingClientRect: that one is scaled by
        // transforms, and /home mounts mid PageTransition's scale-in, so a
        // card measured then came out short and ate the gap below it.
        const height = el.offsetHeight;
        const box = height > 0 && frame ? (boxOf?.(el) ?? null) : null;
        if (box) for (const part of box.children) watch(part);
        return {
          el,
          box,
          span: Number(el.dataset.span) || 1,
          // What the child holds besides its box, which keeps its height.
          around: box ? height - box.offsetHeight : 0,
          ...(box
            ? stopsOf(box, rowOf?.() ?? 0)
            : {
                stops: [{ height, more: "" } satisfies Stop],
                rows: [],
                foot: 0,
                under: 0,
              }),
          shown: height > 0,
        };
      });
      const onPage = measured.filter((m) => m.shown);

      // Each card whole — or, held to a frame, at the stop that fits.
      let at = onPage.map((m) => m.stops.length - 1);
      if (frame) {
        // From the grid's own top, which is the frame's top padding unless
        // something stands above the grid (/home's song).
        const room =
          frame.clientHeight -
          (parseFloat(getComputedStyle(frame).paddingBottom) || 0) -
          topWithin(grid, frame);
        at = fitCards(
          columns,
          onPage.map((m) => ({
            span: m.span,
            stops: m.stops.map((stop) => rowsOf(m.around + stop.height)),
          })),
          // The gap under the last card of a column may hang over the edge.
          Math.floor((room + gapPx) / PACKED_ROW_PX),
        );
      }
      onPage.forEach((m, i) => {
        if (!m.box) return;
        const stop = at[i] < m.stops.length - 1 ? m.stops[at[i]] : null;
        cut(m.el, m.box, footOf?.(m.el) ?? null, stop, m.rows, m.foot, m.under);
      });

      const places = packCards(
        columns,
        onPage.map((m, i) => ({
          span: m.span,
          rows: rowsOf(m.around + m.stops[at[i]].height),
        })),
      );
      for (const m of measured) {
        if (!m.shown) place(m.el, "", "");
      }
      onPage.forEach((m, i) => {
        const { column, row } = places[i];
        const rows = rowsOf(m.around + m.stops[at[i]].height);
        place(m.el, String(column), `${row} / span ${rows}`);
      });
    };

    pack();
    items.forEach(watch);
    if (frame) {
      watch(frame);
      // What's above the grid: its height is room the grid hasn't got.
      for (const el of frame.children) if (el !== grid) watch(el);
    }
    return () => {
      observer.disconnect();
      // Whole again: the next run, or a grid no longer held, starts clean.
      for (const el of items) {
        const box = boxOf?.(el);
        if (!box) continue;
        const rows = Array.from(box.querySelectorAll<HTMLElement>(FIT_ROW));
        cut(
          el,
          box,
          footOf?.(el) ?? null,
          null,
          rows.map((row) => ({ el: row, bottom: 0, counted: false })),
        );
      }
    };
  }, [ref, columns, key, frameRef, boxOf, footOf, rowOf]);
}
