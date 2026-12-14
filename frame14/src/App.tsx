import { useEffect } from "react";
import { RouterProvider } from "react-router";
import { router } from "./router";
import { startSocket } from "./lib/socketWake";

export default function App() {
  // The socket joins once the page is up (0.185.1; lib/socket has had its
  // transport opening since the bundle began to load). From here, because an
  // effect of the outermost component runs after every other of the first
  // commit: the server says the frames' view, theme, screen and nav as a
  // socket joins, and whatever listens for those from an effect is listening.
  useEffect(() => {
    startSocket();
  }, []);
  return <RouterProvider router={router} />;
}
