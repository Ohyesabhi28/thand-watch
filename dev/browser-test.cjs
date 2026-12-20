const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const os = require("node:os"),
  path = require("node:path");
const server = spawn(process.execPath, [path.join(__dirname, "server.mjs")], {
  env: {
    ...process.env,
    PORT: "18961",
    FAMILY_FILE: path.join(os.tmpdir(), crypto.randomUUID() + ".json"),
  },
});
server.stderr.pipe(process.stderr);
(async () => {
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(Error("Server stopped")));
  });
  const browser = await chromium.launch({
    channel: process.env.TEST_BROWSER || "msedge",
    headless: true,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(3500);
    p.on("pageerror", (e) => console.error(e));
    await p.route("https://**/*", (r) =>
      r.request().url().includes("open-meteo.com/v1")
        ? r.fulfill({
            json: {
              current: { temperature_2m: 5, apparent_temperature: 3 },
              daily: { temperature_2m_min: [2] },
            },
          })
        : r.abort(),
    );
    await p.addInitScript(() => {
      window.SpeechRecognition = class {
        start() {
          window.rec = this;
          this.onstart();
        }
        stop() {
          this.onend();
        }
        abort() {}
      };
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          speak(u) {
            window.speech = u;
            u.onstart();
          },
          cancel() {},
          getVoices() {
            return [];
          },
        },
      });
      window.SpeechSynthesisUtterance = class {
        constructor(text) {
          this.text = text;
        }
      };
    });
    await p.goto("http://127.0.0.1:18961/");
    await p.waitForSelector(".first-use");
    await check("thand-home");
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
      [430, 740],
    ]) {
      await p.setViewportSize({ width, height });
      const visible = await p
        .locator(".first-use .landscape,.sample .chip")
        .evaluateAll((nodes) =>
          nodes.every((node) => {
            const box = node.getBoundingClientRect();
            return (
              box.top >= 0 &&
              box.bottom <= innerHeight &&
              box.width > 0 &&
              box.height >= 44 &&
              box.right <= innerWidth
            );
          }),
        );
      assert(visible, "Welcome scene and all three replies fit at " + width);
    }
    for (const width of [320, 371, 375, 540, 541, 680, 681]) {
      await p.setViewportSize({ width, height: 812 });
      const [logo, checkin, dashboard] = await p
        .locator("header .brand,header nav button")
        .evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().toJSON()),
        );
      assert(
        logo.right <= checkin.left &&
          checkin.right <= dashboard.left &&
          dashboard.right <= width &&
          logo.top < checkin.bottom &&
          logo.bottom > checkin.top,
        "Navbar at " + width,
      );
    }
    await p.setViewportSize({ width: 375, height: 812 });
    const effects = () =>
      p
        .locator(".winter-air")
        .evaluate((el) =>
          [
            ...new Set(
              el.getAnimations({ subtree: true }).map((a) => a.animationName),
            ),
          ].sort(),
        );
    assert.deepEqual(await effects(), ["hearth", "soft-snow", "wood-smoke"]);
    await p.click(".chip:last-child");
    await p.waitForSelector(".preview .emergency");
    await p.setViewportSize({ width: 1474, height: 766 });
    await check("thand-landing");
    await p.setViewportSize({ width: 375, height: 812 });
    await p.getByText("Try a demo family").click();
    await p.waitForSelector(".question");
    await p.selectOption("select[aria-label=City]", "Delhi");
    await p.click(".forecast-toggle");
    await p.getByText("Cold outlook", { exact: false }).first().waitFor();
    async function check(name) {
      console.log(
        name,
        await p.evaluate(() => [
          document.documentElement.scrollWidth,
          innerWidth,
        ]),
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.screenshot({ path: path.join(os.tmpdir(), name + ".png") });
    }
    await p.waitForSelector(".landscape.cold");
    await p.route("**/*latitude=19.08*", (r) =>
      r.fulfill({
        json: {
          current: {
            temperature_2m: 29,
            apparent_temperature: 32,
            is_day: 1,
            weather_code: 0,
          },
          daily: { temperature_2m_min: [22] },
        },
      }),
    );
    await p.selectOption("select[aria-label=City]", "Mumbai");
    await p.getByText("Warm conditions").waitFor();
    assert.match(await p.innerText(".latest"), /नमस्ते/);
    await p.selectOption("select[aria-label=City]", "Delhi");
    await p.waitForSelector(".landscape.cold");
    assert.match(await p.innerText(".latest"), /कंबल/);
    await p.click(".forecast-toggle");
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => scrollTo(0, 0));
      for (const item of await p.locator(".voice-orb,.composer .chip").all()) {
        const box = await item.boundingBox();
        assert(
          box.y + box.height <= height && box.x + box.width <= width,
          JSON.stringify({ width, height, box }),
        );
      }
    }
    await p.setViewportSize({ width: 375, height: 812 });
    assert(
      await p.locator(".brand img").evaluate((img) => img.naturalWidth > 0),
    );
    await p.getByText("Start hands-free").click();
    await p.waitForSelector(".assistant.speaking");
    await p.evaluate(() => window.speech.onend());
    await p.waitForSelector(".assistant.listening");
    await p.evaluate(() =>
      window.rec.onresult({ results: [[{ transcript: "नमस्ते" }]] }),
    );
    assert.equal(await p.inputValue("#text"), "नमस्ते");
    assert(await p.isDisabled("#send"));
    await p.click(".voice-orb");
    await p.waitForSelector(".send.ready");
    await p.click(".voice-orb");
    await p.evaluate(() => window.rec.onerror({ error: "not-allowed" }));
    await p.getByText(/Microphone blocked/).waitFor();
    await p.click(".chip:first-child");
    await p.waitForSelector(".send.ready");
    await p.evaluate(() => scrollTo(0, 0));
    await check("thand-form");
    await p.locator(".assistant").scrollIntoViewIfNeeded();
    await check("thand-tea");
    await p.evaluate(() => scrollTo(0, 0));
    await p.setViewportSize({ width: 1280, height: 900 });
    await check("thand-desktop");
    await p.setViewportSize({ width: 375, height: 812 });
    await p.emulateMedia({ reducedMotion: "reduce" });
    assert.deepEqual(await effects(), []);
    assert.equal(
      await p
        .locator(".cloud")
        .evaluate((e) => getComputedStyle(e).animationName),
      "none",
    );
    await p.route("https://api.open-meteo.com/**", (r) => r.abort());
    await p.selectOption("select[aria-label=City]", "Shimla");
    await p
      .getByText(/Weather unavailable/)
      .first()
      .waitFor();
    await p.fill("#text", "hello");
    await p.click("#send");
    await p.waitForSelector(".follow");
    assert.equal(await p.innerText(".mine"), "hello");
    await p.click(".sos");
    await p.waitForSelector("#sentBlock");
    await p.click("#navCheckin");
    await p.fill("#text", "I am okay");
    await p.click("#send");
    await p.click("#toDash");
    await p.waitForSelector(".row.ok");
    await p.waitForSelector(".incident.emergency", { state: "attached" });
    await p.evaluate(() => scrollTo(0, 0));
    await check("thand-dash");
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      for (const selector of [
        ".family-list",
        ".alert-summary",
        ".plot",
        ...(height >= 800 ? [".ring-chart"] : []),
      ]) {
        const box = await p.locator(selector).boundingBox();
        assert(box.y < height && box.x + box.width <= width, selector);
      }
    }
    await p.setViewportSize({ width: 375, height: 812 });
    async function checkSticky() {
      const header = p.locator("header.winter");
      await p.evaluate(() => scrollTo(0, 0));
      await p.waitForSelector("header:not(.compact)");
      const full = await header.boundingBox();
      await p.evaluate(() => scrollTo(0, 240));
      await p.waitForSelector("header.compact");
      const small = await header.boundingBox();
      assert.equal(small.y, 0);
      assert(small.height < full.height);
      await p.evaluate(() => scrollTo(0, 0));
      await p.waitForSelector("header:not(.compact)");
      assert.equal((await header.boundingBox()).height, full.height);
    }
    await checkSticky();
    await p.setViewportSize({ width: 1280, height: 800 });
    await checkSticky();
    await p.setViewportSize({ width: 375, height: 812 });
    const editProfile = p.locator(".edit-person").first();
    await editProfile.click();
    await p.getByLabel("Age", { exact: true }).fill("74");
    await p.getByLabel("Location", { exact: true }).fill("Lucknow");
    await p
      .locator("input[type=file]")
      .setInputFiles(path.join(__dirname, "thand-watch.png"));
    await p.waitForSelector(".portrait img");
    await p.getByText("+ Add contact").click();
    await p.getByLabel("Contact name").fill("Demo contact");
    await p.getByLabel("Relationship").fill("Son");
    await p.getByLabel("Phone number").fill("123");
    await p.getByText("Save changes").click();
    await p.waitForSelector("dialog [role=alert]");
    await p.getByLabel("Phone number").fill("+1 202 555 0123");
    assert.equal(await p.locator("dialog [role=alert]").count(), 0);
    await check("thand-profile");
    await p.getByText("Save changes").click();
    await p.waitForSelector(".person img");
    await p.reload();
    await p.waitForSelector(".person img");
    assert.equal(
      await p.locator(".dial").first().getAttribute("href"),
      "tel:+12025550123",
    );
    await editProfile.click();
    assert.equal(await p.getByLabel("Age", { exact: true }).inputValue(), "74");
    assert.equal(
      await p.getByLabel("Location", { exact: true }).inputValue(),
      "Lucknow",
    );
    await p.getByText("Remove photo").click();
    await p.getByText("Cancel", { exact: true }).click();
    await p.waitForSelector(".person img");
    await editProfile.click();
    await p.getByText("Remove photo").click();
    await p.getByText("Remove", { exact: true }).click();
    await p.getByText("Save changes").click();
    await p.waitForSelector(".person img", { state: "detached" });
    assert.equal(await p.locator(".dial").count(), 0);
    const person = p.locator(".person").first();
    await person.click();
    assert(await p.getByLabel("Filter trends by elder").inputValue());
    await person.click();
    assert.equal(await p.getByLabel("Filter trends by elder").inputValue(), "");
    assert.equal(await p.locator(".ring-chart strong").innerText(), "3");
    await p.getByRole("button", { name: "Alerts", exact: true }).click();
    assert.equal(await p.locator(".ring-chart strong").innerText(), "2");
    await p.locator(".column").last().click();
    assert.equal(await p.locator(".event").count(), 2);
    await p.getByText("Explore sample week").click();
    await p.getByLabel("Previous week").click();
    await p.getByLabel("Next week").click();
    await p.getByLabel("Filter trends by elder").selectOption("sample0");
    assert.equal(await p.locator(".ring-chart strong").innerText(), "7");
    await p.getByText("Return to family data").click();
    await p.click(".alert-summary");
    await p.click(".incident.emergency button");
    await p.getByText("Resolve", { exact: true }).click();
    await p.waitForSelector(".incident.emergency", { state: "detached" });
    await p.reload();
    await p.click("summary");
    await p
      .getByText(/SOS · resolved/)
      .first()
      .waitFor();
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.getByText("Explore sample week").click();
    await p.evaluate(() => scrollTo(0, 0));
    await check("thand-wide");
    await p.getByText("Return to family data").click();
    await p.locator(".dash-links .primary").click();
    await p.getByLabel("Elder name", { exact: true }).fill("A".repeat(60));
    await p.locator(".manage .primary").click();
    await p.waitForSelector(".assistant");
    await p.click("#navDash");
    await p.setViewportSize({ width: 375, height: 812 });
    await check("thand-long");
    await p.click("#navCheckin");
    let saved = 0;
    p.on("request", (r) => {
      if (r.url().endsWith("/api/checkin")) saved++;
    });
    async function say(words) {
      await p.waitForSelector(".assistant.speaking");
      await p.evaluate(() => window.speech.onend());
      await p.waitForSelector(".assistant.listening");
      await p.evaluate((text) => {
        const rec = window.rec;
        rec.onresult({
          results: [Object.assign([{ transcript: text }], { isFinal: true })],
        });
        rec.onend();
        rec.onend();
      }, words);
    }
    await p.getByText("Start hands-free").click();
    await p.evaluate(() => window.speech.onend());
    await p.evaluate(() => window.rec.onerror({ error: "no-speech" }));
    await p.waitForSelector(".assistant.speaking");
    assert.match(await p.evaluate(() => window.speech.text), /फिर से/);
    await say("रुको");
    await p.getByText(/Stopped. This reply/).waitFor();
    assert.equal(saved, 0);
    await p.getByText("Start hands-free").click();
    await say("मुझे चक्कर आ रहा है");
    await p.waitForSelector(".follow");
    await say("हाँ मेरे पास कोई है");
    await p.waitForSelector("#sentBlock");
    assert.equal(saved, 2);
    assert.equal(await p.locator(".mine").count(), 2);
    await p.evaluate(() => window.speech.onend());
    await p.waitForSelector(".assistant.idle");
    console.log("PASS");
  } finally {
    await browser.close();
  }
})().finally(() => server.kill());
