/**
 * Monthly electricity bills of the synthetic ADEETIE Foundry enterprise.
 *
 * SYNTHETIC. The kWh figures come from the synthetic test data set built outside the repo
 * (adeetie-test-data/meter_readings_monthly.csv, scenario "Satluj Castings Pvt Ltd"). Its
 * baseline months add up to the 4,812,000 kWh the demo seed uses for the year
 * (`ADEETIE_BASELINE_FACTS`), so the monthly and the annual fixtures describe the same plant.
 * Sub-meter readings sit within 1.5% of billed in every month.
 *
 * Bills are calendar months. Nothing here is a real enterprise, meter or reading.
 */

export interface MonthlyBillFixture {
  month: string;
  periodStart: string;
  periodEnd: string;
  billedKwh: number;
  submeterKwh: number;
}

function lastDay(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(d).padStart(2, "0")}`;
}

function bill(month: string, billedKwh: number, submeterKwh: number): MonthlyBillFixture {
  return { month, periodStart: `${month}-01`, periodEnd: lastDay(month), billedKwh, submeterKwh };
}

/** April 2024 to March 2025. */
export const ADEETIE_BASELINE_BILLS: readonly MonthlyBillFixture[] = [
  bill("2024-04", 412_500, 409_305),
  bill("2024-05", 406_400, 404_513),
  bill("2024-06", 407_800, 413_682),
  bill("2024-07", 377_300, 375_925),
  bill("2024-08", 384_400, 384_209),
  bill("2024-09", 393_200, 396_042),
  bill("2024-10", 405_100, 406_745),
  bill("2024-11", 401_900, 398_370),
  bill("2024-12", 427_400, 423_023),
  bill("2025-01", 373_100, 376_463),
  bill("2025-02", 399_700, 403_302),
  bill("2025-03", 423_200, 425_446),
];

/** November 2025 to October 2026, after the induction furnace was commissioned. */
export const ADEETIE_POST_BILLS: readonly MonthlyBillFixture[] = [
  bill("2025-11", 1_168_200, 1_184_775),
  bill("2025-12", 1_179_600, 1_171_406),
  bill("2026-01", 1_134_800, 1_124_428),
  bill("2026-02", 1_103_000, 1_102_060),
  bill("2026-03", 1_224_600, 1_232_340),
  bill("2026-04", 1_191_400, 1_207_809),
  bill("2026-05", 1_210_700, 1_198_840),
  bill("2026-06", 1_114_600, 1_102_145),
  bill("2026-07", 1_065_600, 1_080_033),
  bill("2026-08", 1_085_600, 1_084_009),
  bill("2026-09", 1_128_100, 1_143_950),
  bill("2026-10", 1_163_900, 1_162_799),
];

export const KWH_TO_MJ = 3.6;
