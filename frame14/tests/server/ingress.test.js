// routes/ingress.js, served alone on ingress_port (8099). It answers every
// request with the page that sends the tab on to web_ui_url — and the add-on's
// watchdog depends on it: config.yaml's `watchdog: "http://[HOST]:[PORT:8099]/"`
// has the Supervisor ask GET / on this port and restart the add-on after two
// answers that aren't under 300. A 200 here is the add-on being up.
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../config.js", async (orig) => ({
  ...(await orig()),
  WEB_UI_URL: "http://192.0.2.10:4000",
}));

import ingressRouter from "../../routes/ingress.js";

const app = express();
app.use(ingressRouter);

describe("the ingress port", () => {
  it("answers GET / with a 200 page, as the watchdog needs", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toContain("http://192.0.2.10:4000/");
  });

  it("answers an ingress path the same way", async () => {
    const res = await request(app).get("/api/hassio_ingress/abc/whatever");
    expect(res.status).toBe(200);
  });
});
