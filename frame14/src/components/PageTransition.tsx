import { Box } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Let the page grow past the viewport so the scroll container can reach its
   *  end — a fixed 100% height clips the tail of scrollable routes. */
  grow?: boolean;
}

/**
 * A page mounted while the launch waits to show it whole (`<html
 * data-splash="pending">`: a kept screen up, or a quick launch with no logo)
 * is revealed at once by lib/splash's pageReady, in the same task as its
 * first render — so it mustn't be entering then: the reveal came at the
 * animation's first frame, and a still picture of Home gave way to a page
 * at nothing fading and scaling up (0.187.1). Read once, as the page mounts:
 * a later page — a navigation, the kept screen's nav tap followed — mounts
 * after the attribute has gone, and enters as ever. Under the logo ("up")
 * the entrance plays hidden and is over before the hand-over.
 */
const revealedWhole = () => document.documentElement.dataset.splash === "pending";

/** Route mount animation: Chakra's own fade-in + scale-in. */
export function PageTransition({ children, grow }: Props) {
  const [still] = useState(revealedWhole);
  return (
    <Box
      animationName={still ? undefined : "fade-in, scale-in"}
      animationDuration="slow"
      data-page-transition={still ? "still" : "enter"}
      width="100%"
      height={grow ? "auto" : "100%"}
      minHeight={grow ? "100%" : undefined}
      // Growing, a `PageShell fill` page resolves its 100% height against auto,
      // and whatever is sized by the space left over — the solar chart — gets
      // 0px. A one-row grid fixes that: the row stretches to the min-height (and
      // past it with content), and a grid area is a definite height to divide.
      // Scoped to fill pages because the row takes all the slack, which would
      // push down the second child of a page that renders two (/home does).
      // A PageShell takes the row by stretching, not by its `height: 100%`,
      // and doesn't clip (0.131.1): both are for the frame, which doesn't
      // scroll. With them WebKit — Safari, the iPhone's home-screen app —
      // held the row to the screen's height, so on a phone /energy's month
      // card got the sliver under the Today card and its chart ran out of it,
      // under the nav (/weather's hourly chart too). Chromium grew the row
      // either way. Only a PageShell: the framed Clock's and Photos' fill
      // boxes keep their own sizing.
      css={
        grow
          ? {
              "&:has(> [data-page-fill])": {
                display: "grid",
                gridTemplateRows: "1fr",
                gridTemplateColumns: "minmax(0, 1fr)",
              },
              "& > [data-page-fill][data-page-shell]": {
                height: "auto",
                overflow: "visible",
              },
            }
          : undefined
      }
    >
      {children}
    </Box>
  );
}
