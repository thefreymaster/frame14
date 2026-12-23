/** The add-on version this bundle was built as (vite.config.ts). */
declare const __APP_VERSION__: string;

interface Window {
  /**
   * Fully Kiosk Browser's JavaScript interface, on the page while "Enable
   * JavaScript Interface" is on in Fully's Advanced Web Settings — the calls
   * ScreenListener makes (0.129; brightness 0.131). The Frame14 app for
   * Android (android/, 0.191.0) gives its page the same object, by the same
   * name: a call the page starts making goes into its Bridge.java too
   * (androidApp.test). Absent in any other browser.
   */
  fully?: {
    turnScreenOn(): void;
    turnScreenOff(): void;
    /** 0 to 255. */
    setScreenBrightness?(level: number): void;
    /** 0 to 255, as the screen is now. */
    getScreenBrightness?(): number;
    /** An Android sensor's last value by its type — 5 is the ambient light, in lux (0.137). */
    getSensorValue?(type: number): number;
    /** The device's sensors, as JSON. */
    getSensorInfo?(): string;
    /** The Frame14 app's alone: whether it should listen for the wake word. */
    listenForWakeWord?(on: boolean): void;
    /** The Frame14 app's alone: the turn it began has left the screen. */
    voiceOver?(): void;
    /** The Frame14 app's alone: that turn was tapped away, so drop its run. */
    cancelVoice?(): void;
  };
}
