// routes/ingress.js, served alone on ingress_port (8099). It answers every
// request with the page that sends the tab on to web_ui_url — Home Assistant's
// sidebar entry and its Open Web UI button open it, so it must always be a 200
// page, whatever path the ingress proxy adds.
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
  it("answers GET / with a 200 page, as the sidebar and Open Web UI need", async () => {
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
