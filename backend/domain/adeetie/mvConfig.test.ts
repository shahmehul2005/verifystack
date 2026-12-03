import { describe, expect, it } from "vitest";
import {
  MV_CONFIG,
  MV_CONFIG_STATUS,
  MV_CONFIG_VERSION,
  MV_MIN_SAVINGS_PCT,
  MV_MIN_SUSTAINED_PERIODS,
  MV_PROVISIONAL_NOTICE,
  MV_PROVISIONAL_SENTENCE,
  MV_SAVINGS_BOUNDARY,
  mvIsProvisional,
  mvProductDefaults,
  mvReportDisclaimer,
  sustainedStatement,
} from "./mvConfig";
import { ADEETIE_MIN_SAVINGS_PCT } from "../calc/sec";
import { MIN_ENERGY_SAVINGS_PCT } from "../packs/adeetie/scheme";
import { ADEETIE_PACKS } from "../packs/adeetie";

describe("M&V parameters", () => {
  it("pins the values, so a change is a deliberate, versioned edit", () => {
    expect(MV_CONFIG_VERSION).toBe("0.1.0");
    expect(MV_MIN_SAVINGS_PCT).toBe(10);
    expect(MV_MIN_SUSTAINED_PERIODS).toBe(2);
    expect(MV_SAVINGS_BOUNDARY).toBe("plant");
  });

  it("is provisional until BEE's procedure is held", () => {
    expect(MV_CONFIG_STATUS).toBe("provisional");
    expect(mvIsProvisional()).toBe(true);
    expect(MV_CONFIG.reason).toMatch(/not issued its M&V procedure/);
  });

  it("gives every parameter a status and a source", () => {
    for (const [name, p] of Object.entries(MV_CONFIG.parameters)) {
      expect(["guideline", "product_default"], name).toContain(p.status);
      expect(p.source.length, name).toBeGreaterThan(20);
    }
  });

  it("names the parameters no document states", () => {
    expect(mvProductDefaults().sort()).toEqual(["minSustainedPeriods", "savingsBoundary"]);
  });

  it("states the boundary difference from the guidelines instead of hiding it", () => {
    const b = MV_CONFIG.parameters.savingsBoundary;
    expect(b.note).toMatch(/whole-plant/);
    expect(b.note).toMatch(/equipment or technology boundary/);
  });

  it("is the one source of the savings threshold", () => {
    expect(ADEETIE_MIN_SAVINGS_PCT).toBe(MV_MIN_SAVINGS_PCT);
    expect(MIN_ENERGY_SAVINGS_PCT).toBe(MV_MIN_SAVINGS_PCT);
    expect(ADEETIE_PACKS.length).toBeGreaterThan(0);
    for (const pack of ADEETIE_PACKS) {
      expect(pack.sec_config?.minSavingsPct, pack.pack_id).toBe(MV_MIN_SAVINGS_PCT);
    }
  });
});

describe("what the screens and the report say", () => {
  it("carries the version in every provisional statement", () => {
    expect(MV_PROVISIONAL_NOTICE).toContain(MV_CONFIG_VERSION);
    expect(MV_PROVISIONAL_SENTENCE).toContain(MV_CONFIG_VERSION);
    expect(mvReportDisclaimer()[0]).toContain(MV_CONFIG_VERSION);
  });

  it("prints each parameter on the report disclaimer", () => {
    const text = mvReportDisclaimer().join("\n");
    expect(text).toMatch(/Minimum saving: 10%/);
    expect(text).toMatch(/Boundary: whole plant/);
    expect(text).toMatch(/Sustained: 2 post-implementation runs/);
  });

  it("does not call a run count a count of periods above the threshold", () => {
    expect(sustainedStatement(0)).toMatch(/Fewer than 2/);
    expect(sustainedStatement(1)).toMatch(/not yet demonstrated as sustained/);
    const enough = sustainedStatement(3);
    expect(enough).toMatch(/3 post-implementation runs are recorded/);
    expect(enough).toMatch(/not tested here/);
    expect(enough).not.toMatch(/demonstrated as sustained\.$/);
  });
});
