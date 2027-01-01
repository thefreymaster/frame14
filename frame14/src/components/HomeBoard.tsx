import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, Grid, useMediaQuery } from "@chakra-ui/react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { HomeCardSlot } from "./HomeCardSlot";
import { HomeCardDialog } from "./HomeCardDialog";
import { HomeCardFace } from "./HomeCardFace";
import { HomeLayoutToolbar } from "./HomeLayoutToolbar";
import { toaster } from "./ui/toaster";
import { useLongPress } from "../hooks/useLongPress";
import {
  PACKED_ROW_PX,
  usePackedGrid,
  type GridFit,
} from "../hooks/usePackedGrid";
import { hapticTick } from "../lib/haptics";
import { setHomeArranging } from "../lib/homeArranging";
import {
  clearHomeLayout,
  defaultHomeLayout,
  homeGridFor,
  HOME_FIT_QUERY,
  HOME_MORE_REM,
  loadHomeLayout,
  saveHomeLayout,
  type HomeCardId,
  type HomeColumns,
  type HomeLayout,
} from "../lib/homeLayout";

// A wall panel left mid-arrange would sit there with dashed outlines until
// someone noticed. Quietly finish instead.
const EDIT_IDLE_MS = 90_000;

// After a card trades places mid-drag, the grid re-packs under the finger and
// can put the card it just passed back beneath it. Wait for this much travel
// before trading again, or the two flip back and forth.
const SWAP_TRAVEL_PX = 32;

// The board never animates a card into place, so sortable has nothing to do.
const noTransforms = () => null;

// The part of a card's slot that is cut short when the board must fit the
// screen: the card itself (a Board), so its own edge and corners close it.
const cardOf: GridFit["box"] = (slot) =>
  slot.querySelector<HTMLElement>(":scope > .home-card-body > .chakra-card__root");
// And its foot, with the button to the whole card (HomeCardSlot) — a row
// HOME_MORE_REM tall, in the pixels of this screen's type.
const footOf: GridFit["foot"] = (slot) =>
  slot.querySelector<HTMLElement>(":scope > .home-card-foot");
const moreRow: GridFit["row"] = () =>
  HOME_MORE_REM *
  (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

/**
 * The /home cards, rearrangeable. Press and hold any card to start arranging;
 * cards then drag to a new place, on a grid of more than one column take a
 * width from the picker under each card, and hide or show with the eye at
 * each card's corner (HomeCardHideButton). A hidden card is left off the page,
 * and comes back as a stand-in while arranging so it can be shown again. The
 * result is saved for this device and grid (lib/homeLayout.ts).
 *
 * While arranging, the rest of the shell steps back: HomeBoard tells
 * lib/homeArranging, and Layout veils the header and the navs and makes them
 * inert until Done.
 *
 * The page is one grid of `columns` equal columns. Cards differ in height, and
 * a plain grid would make every card in a row as tall as the tallest, leaving
 * gaps under the short ones, so the grid is packed (hooks/usePackedGrid,
 * lib/packCards): each card's column is fixed by its place in the order, and
 * it sits directly under the cards above it in those columns, as the old
 * fixed columns did, while any card can span any number of them. A card
 * changing height — a section expanding, data arriving — moves only the cards
 * under it; no card moves sideways (0.126; the `row dense` grid before put a
 * card in the first hole it fit, so one card's height could move another's
 * column).
 *
 * Dragging reorders the real list while the card is in the air (onDragOver),
 * so the grid packs around it and shows exactly where it will land.
 *
 * `cards` holds what this install has (lib/features, 0.159.0): a card left
 * out of it — a feature that isn't set up — isn't on the board at all, not
 * even while arranging, and keeps its saved place for when it is.
 *
 * `top` is drawn above the cards, no card of the layout (the song playing,
 * where there is no first card to hold it), and not while arranging: the
 * column lanes are drawn from the board's top gutter.
 */
export function HomeBoard({
  columns,
  cards,
  top,
}: {
  columns: HomeColumns;
  cards: Partial<Record<HomeCardId, React.ReactNode>>;
  top?: React.ReactNode;
}) {
  const grid = homeGridFor(columns);
  const [layout, setLayout] = useState<HomeLayout>(() => loadHomeLayout(grid));
  const [editing, setEditing] = useState(false);
  const [activeId, setActiveId] = useState<HomeCardId | null>(null);
  const [activity, setActivity] = useState(0);
  // The card opened out whole (HomeCardDialog); it stays named while its
  // dialog closes, so the card is there through the exit.
  const [expanded, setExpanded] = useState<HomeCardId | null>(null);
  const [expandedOpen, setExpandedOpen] = useState(false);

  const gridRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  // Fitted to the screen, not scrolled (0.171.0), wherever there is the room
  // (HOME_FIT_QUERY) — except while arranging, when every card is whole, with
  // its width picker under it, and the page scrolls to reach them all.
  const [roomy] = useMediaQuery([HOME_FIT_QUERY], { ssr: false });
  const fits = roomy && !editing;
  const beforeDrag = useRef<HomeLayout | null>(null);
  // The order as the drag has it, kept as each move is applied: the drop
  // fires before React has committed the last move's state, so `layout` in
  // the handler is a render behind — a card dragged across in one move was
  // shown in its new place and saved in its old (0.139).
  const liveLayout = useRef<HomeLayout | null>(null);
  const lastSwapAt = useRef<{ x: number; y: number } | null>(null);

  const longPress = useLongPress(
    () => {
      hapticTick();
      setEditing(true);
    },
    // A hold on a part of a card with a hold of its own — a dimmable light's
    // tile on the Lights card, whose hold opens its drawer (0.143) — is that
    // one's; the rest of the card still starts arranging.
    { enabled: !editing, ignore: "[data-long-press]" },
  );

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short hold before a touch drag, so a quick swipe still scrolls the
    // page (the cards leave the touch to this sensor, HomeCardSlot). The
    // tolerance is under the browser's own: Chrome on Android starts a scroll
    // past 8px, and a finger that drifts that far inside the hold must lose
    // the card, not have the page scroll under it once the drag has begun —
    // a scroll under way can no longer be cancelled, and the card snapped
    // back (0.139).
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // Whatever the finger is over wins; between cards, the nearest one.
  const collisionDetection: CollisionDetection = useCallback((args) => {
    const hits = pointerWithin(args);
    return hits.length > 0 ? hits : closestCenter(args);
  }, []);

  // A phone shows the two-column order, every card full width.
  const spanOf = (span: number) => Math.min(span, columns);

  // Hidden cards are on the board only while arranging, as stand-ins; a
  // card the install hasn't got, never.
  const present = layout.filter((card) => cards[card.id] !== undefined);
  const shown = editing ? present : present.filter((card) => !card.hidden);
  const order = shown.map((card) => card.id);
  // The set, order and widths of the cards: a new width re-packs too.
  const layoutKey = shown
    .map((card) => `${card.id}:${spanOf(card.span)}`)
    .join();

  // What's above the grid takes room from it: fitted again as it comes and
  // goes.
  const showTop = !editing && Boolean(top);

  usePackedGrid(
    gridRef,
    columns,
    // `fits` and `columns` are the hook's own to watch.
    `${layoutKey}|${editing ? "arranging" : "arranged"}|${showTop ? "top" : ""}`,
    fits
      ? { frame: boardRef, box: cardOf, foot: footOf, row: moreRow }
      : undefined,
  );

  useEffect(() => {
    setHomeArranging(editing);
    return () => setHomeArranging(false);
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => setEditing(false), EDIT_IDLE_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !activeId) setEditing(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [editing, activity, activeId]);

  function onDragStart({ active }: DragStartEvent) {
    beforeDrag.current = layout;
    liveLayout.current = layout;
    lastSwapAt.current = null;
    setActiveId(active.id as HomeCardId);
    setActivity((n) => n + 1);
  }

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over || over.id === active.id) return;
    const rect = active.rect.current.translated;
    const at = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : null;
    const last = lastSwapAt.current;
    if (
      last &&
      at &&
      Math.hypot(at.x - last.x, at.y - last.y) < SWAP_TRAVEL_PX
    ) {
      return;
    }
    lastSwapAt.current = at;
    setLayout((prev) => {
      const from = prev.findIndex((card) => card.id === active.id);
      const to = prev.findIndex((card) => card.id === over.id);
      const next = from < 0 || to < 0 ? prev : arrayMove(prev, from, to);
      liveLayout.current = next;
      return next;
    });
  }

  function onDragEnd() {
    const final = liveLayout.current ?? layout;
    if (JSON.stringify(final) !== JSON.stringify(beforeDrag.current)) {
      setLayout(final);
      saveHomeLayout(grid, final);
    }
    endDrag();
  }

  function onDragCancel() {
    if (beforeDrag.current) setLayout(beforeDrag.current);
    endDrag();
  }

  function endDrag() {
    beforeDrag.current = null;
    liveLayout.current = null;
    lastSwapAt.current = null;
    setActiveId(null);
    setActivity((n) => n + 1);
  }

  function setSpan(id: HomeCardId, span: number) {
    const next = layout.map((card) =>
      card.id === id ? { ...card, span } : card,
    );
    setLayout(next);
    saveHomeLayout(grid, next);
    setActivity((n) => n + 1);
  }

  function setHidden(id: HomeCardId, hidden: boolean) {
    const next = layout.map((card) =>
      card.id === id
        ? { id: card.id, span: card.span, ...(hidden ? { hidden } : {}) }
        : card,
    );
    setLayout(next);
    saveHomeLayout(grid, next);
    setActivity((n) => n + 1);
  }

  function reset() {
    clearHomeLayout(grid);
    setLayout(defaultHomeLayout(grid));
    setActivity((n) => n + 1);
    toaster.create({
      title: "Layout reset",
      description:
        "Cards are back in their default places and widths, all shown.",
      type: "info",
    });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <Box
        ref={boardRef}
        className="home-board"
        data-editing={editing || undefined}
        data-fits={fits || undefined}
        position="relative"
        width="100%"
        // Fitted, the board is the page's height exactly (Layout's
        // `--page-height`) and the grid is held to it; nothing is clipped
        // here, so a board that can't be made to fit still scrolls.
        height={fits ? "var(--page-height)" : undefined}
        css={{ "--home-more-height": `${HOME_MORE_REM}rem` }}
        minHeight={fits ? undefined : "100%"}
        p="gutter"
        // Room to scroll the last card (and its width picker) clear of the
        // arranging bar.
        pb={editing ? "12rem" : fits ? "gutter" : "4"}
        onPointerDownCapture={
          editing ? () => setActivity((n) => n + 1) : undefined
        }
        {...longPress}
      >
        {showTop && top}
        {/* While arranging, the columns themselves show as dashed lanes, so
            a width reads as "this many of these". */}
        {editing && columns > 1 && (
          <Grid
            aria-hidden
            position="absolute"
            inset="gutter"
            templateColumns={`repeat(${columns}, minmax(0, 1fr))`}
            columnGap="gutter"
            pointerEvents="none"
          >
            {Array.from({ length: columns }, (_, i) => (
              <Box
                key={i}
                // The cards' radius (the theme's surface, on the Card recipe).
                rounded="surface"
                borderWidth="2px"
                borderStyle="dashed"
                borderColor="border.emphasized"
              />
            ))}
          </Grid>
        )}

        <SortableContext items={order} strategy={noTransforms}>
          <Grid
            ref={gridRef}
            className="home-grid"
            position="relative"
            templateColumns={`repeat(${columns}, minmax(0, 1fr))`}
            autoRows={`${PACKED_ROW_PX}px`}
            columnGap="gutter"
            rowGap="0"
            alignItems="start"
          >
            {shown.map((card) => (
              <HomeCardSlot
                key={card.id}
                id={card.id}
                editing={editing}
                span={spanOf(card.span)}
                grid={grid}
                resizable={columns > 1}
                hidden={card.hidden === true}
                onSpanChange={(span) => setSpan(card.id, span)}
                onHiddenChange={(hidden) => setHidden(card.id, hidden)}
                onExpand={() => {
                  setExpanded(card.id);
                  setExpandedOpen(true);
                }}
              >
                {cards[card.id]}
              </HomeCardSlot>
            ))}
          </Grid>
        </SortableContext>
      </Box>

      {/* Portalled for the same reason as the toolbar: a fixed overlay under
          PageTransition's transform would be offset from the finger. */}
      {createPortal(
        <DragOverlay>
          {activeId && (
            <Box
              className="home-card home-card-lifted"
              data-editing
              shadow="lg"
              rounded="surface"
            >
              <HomeCardFace
                id={activeId}
                editing
                hidden={layout.some((c) => c.id === activeId && c.hidden)}
              >
                {cards[activeId]}
              </HomeCardFace>
            </Box>
          )}
        </DragOverlay>,
        document.body,
      )}

      <HomeCardDialog
        id={expanded}
        open={expandedOpen && !editing}
        onClose={() => setExpandedOpen(false)}
      >
        {expanded && cards[expanded]}
      </HomeCardDialog>

      <HomeLayoutToolbar
        open={editing}
        resizable={columns > 1}
        onDone={() => setEditing(false)}
        onReset={reset}
      />
    </DndContext>
  );
}
