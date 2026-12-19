import { useEffect } from "react";
import { socket } from "../lib/socket";
import { autoReload } from "../lib/appVersion";

export function useReady() {
  useEffect(() => {
    // From the server, not the service worker's kept page (lib/shell): the
    // server that has just started may be a new build.
    function onReady() {
      autoReload("restart");
    }
    socket.on("ready", onReady);
    return () => {
      socket.off("ready", onReady);
    };
  }, []);
}
