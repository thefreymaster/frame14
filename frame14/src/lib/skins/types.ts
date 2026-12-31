import type { SystemStyleObject } from "@chakra-ui/react";

/**
 * The parts of the app a skin restyles. A part is a place a component says it
 * is (`skin("card")`), never a palette; a skin gives the styles of the parts it
 * draws its own way and leaves the others alone.
 */
export type SkinPartName =
  | "page"
  | "overlay"
  | "toaster"
  | "card"
  | "cardHeader"
  | "cardTitle"
  | "cardBody"
  | "button"
  | "buttonBare"
  | "buttonColor"
  // Forms and the rest of Chakra's parts.
  | "field"
  | "selectArrow"
  | "selectField"
  | "fieldLabel"
  | "fieldHelp"
  | "fieldError"
  | "dataLabel"
  | "dataValue"
  | "emptyIcon"
  | "emptyTitle"
  | "emptyText"
  | "skeleton"
  | "spinner"
  | "separator"
  | "link"
  | "ringTrack"
  | "ringRange"
  | "actionBar"
  | "actionBarRule"
  | "squared"
  | "chip"
  | "chipOutline"
  | "tabList"
  | "tab"
  | "segmentRoot"
  | "segmentItem"
  | "segmentIndicator"
  | "themeSegments"
  | "switchControl"
  | "switchThumb"
  | "sliderTrack"
  | "sliderRange"
  | "sliderThumb"
  | "sliderMarker"
  | "sliderMarkerTick"
  | "progressTrack"
  | "progressRange"
  | "toast"
  | "toastText"
  | "toastIndicator"
  | "toastClose"
  | "tooltip"
  | "menu"
  | "menuRow"
  | "menuFacts"
  | "menuRule"
  | "sheet"
  | "sheetHeader"
  | "sheetTitle"
  | "sheetBody"
  | "statusLamp"
  | "chatQuestion"
  | "backdrop"
  | "closeButton"
  | "header"
  | "headerName"
  | "headerWord"
  | "statusIcon"
  | "nav"
  | "navStrip"
  | "navEntry"
  // A light's, a fan's or a scene's tile as a row: the button (with its
  // lamp), its tag, and what is in the tag.
  | "rowTile"
  | "tileTag"
  | "tileIcon"
  | "tileText"
  | "tileName"
  | "tileStatus"
  | "tileFill"
  | "fanRow"
  | "fanGrid"
  // A thermostat's tile.
  | "climateTile"
  | "climateName"
  | "climateReading"
  | "statusChip"
  // A big figure in its pill, and the unit beside it.
  | "readout"
  | "readoutUnit"
  // A big figure with no pill of its own.
  | "figure"
  // A dial and what stands about it.
  | "dialPane"
  | "dialFace"
  | "dialTicks"
  | "dialFooter"
  | "dialReading"
  | "dialStatus"
  | "dialStatusText"
  | "dialLine"
  | "modeControl"
  | "fanSpeed"
  | "fanStops"
  // Inside the dialogs, sheets and drawers.
  | "favoriteButton"
  | "cameraLight"
  | "caption"
  | "swatch"
  | "lamp"
  | "sheetWell"
  | "rangeTrack"
  | "rangeMarker"
  | "ratingSegment"
  | "chatLog"
  | "typingDots"
  // A first card's title block: a frame round boxes (the frame's clock, the
  // phone's weather and the desktop's).
  | "titleBlock"
  | "titleClock"
  | "titleCompact"
  | "titleForecast"
  // The power flow, and the day under it.
  | "flow"
  | "flowNode"
  | "flowIcon"
  | "flowWire"
  | "flowWave"
  | "flowTrace"
  | "flowValue"
  | "flowLabel"
  | "energyToday"
  | "sparkline"
  // A list of events, and the printer's job.
  | "eventList"
  | "eventRow"
  | "printerJob"
  | "printerStatus"
  // A Chakra Alert, as a row.
  | "alert"
  | "alertContent"
  | "alertTitle"
  | "alertDescription"
  | "alertIndicator"
  | "voiceWords"
  // A day's low-to-high bar, the power lines' chart, their key and dot.
  | "dayRange"
  | "powerChart"
  | "powerKey"
  | "powerDot"
  // A bar in a team's colour, the digital clock's figures and the timer's.
  | "hudSquare"
  | "clockFigure"
  | "timerReading"
  | "voiceBackdrop";

/** A part's styles: in either mode, and what differs by day and by night. */
export interface SkinPart {
  base?: SystemStyleObject;
  light?: SystemStyleObject;
  dark?: SystemStyleObject;
}

/** A value by day and by night. */
export interface SkinValue {
  light: string;
  dark: string;
}

export interface Skin {
  parts: Partial<Record<SkinPartName, SkinPart>>;
  /** CSS custom properties on <html> while the skin is worn, by mode. */
  vars: { light: Record<string, string>; dark: Record<string, string> };
  /**
   * Chakra's colour tokens as this skin has them, by their path ("bg.panel"),
   * by day and by night (components/ui/provider writes them).
   */
  tokens: Record<string, SkinValue>;
  /** The shadow of its menus (the theme's `menu` shadow), where it has one. */
  menuShadow?: string;
  /** Its chip in Settings' Theme row (components/PaletteSwatch). */
  swatch: SystemStyleObject;
  /** The font of the words, the headings and the big numbers. */
  fonts: { body: string; display: string };
}
