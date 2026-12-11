import { describe, expect, it } from "vitest";
import { gradeFor, normalize, normalizeInverse, scoreProperty } from "../scoring.ts";
import type { NeighborhoodData, PropertyInputs } from "../../types.ts";
import sampleData from "../../data/sampleProperties.json";

const goodNeighborhood: NeighborhoodData = {
  county: "Travis County", state: "TX", medianIncome: 86000,
  vacancyRate: 0.038, populationGrowthPct: 2.6, fmrRent: 1720, source: "census-hud",
};

const baseProperty: PropertyInputs = {
  address: "100 Maple Ave, Austin, TX", propertyType: "residential",
  price: 300000, monthlyRent: 2400, squareFeet: 1500, yearBuilt: 2005,
  hoaMonthly: 0, propertyTaxAnnual: 3600,
  sources: {
    price: "user", monthlyRent: "user", squareFeet: "user",
    yearBuilt: "user", hoaMonthly: "user", propertyTaxAnnual: "user",
  },
};

describe("normalize", () => {
  it("maps linearly and clamps", () => {
    expect(normalize(50, 0, 100)).toBe(50);
    expect(normalize(-10, 0, 100)).toBe(0);
    expect(normalize(200, 0, 100)).toBe(100);
  });
  it("inverse normalization flips low values high", () => {
    expect(normalizeInverse(0.02, 0.02, 0.12)).toBe(100);
    expect(normalizeInverse(0.12, 0.02, 0.12)).toBe(0);
  });
});

describe("scoreProperty", () => {
  it("scores a healthy deal higher than a bad one", () => {
    const good = scoreProperty(baseProperty, goodNeighborhood);
    const bad = scoreProperty(
      { ...baseProperty, price: 800000, monthlyRent: 2200, yearBuilt: 1950, hoaMonthly: 450 },
      { ...goodNeighborhood, vacancyRate: 0.11, medianIncome: 38000, populationGrowthPct: -1 }
    );
    expect(good.total).toBeGreaterThan(bad.total + 20);
    expect(good.grade).not.toBe("F");
    expect(bad.grade).toBe("F");
  });

  it("shifts weights between residential and commercial", () => {
    const res = scoreProperty(baseProperty, goodNeighborhood);
    const com = scoreProperty({ ...baseProperty, propertyType: "commercial" }, goodNeighborhood);
    expect(res.total).not.toBe(com.total);
  });

  it("explains every metric in plain language", () => {
    const score = scoreProperty(baseProperty, goodNeighborhood);
    for (const m of score.metrics) {
      expect(m.score).toBeGreaterThanOrEqual(0);
      expect(m.score).toBeLessThanOrEqual(100);
      expect(m.explanation.split(" ").length).toBeGreaterThan(4);
    }
  });

  it("never crashes on zero values", () => {
    const score = scoreProperty(
      { ...baseProperty, price: 0, monthlyRent: 0, hoaMonthly: 0, propertyTaxAnnual: 0 },
      { ...goodNeighborhood, fmrRent: 0 }
    );
    expect(score.total).toBeGreaterThanOrEqual(0);
  });

  it("grades on the documented bands", () => {
    expect(gradeFor(85)).toBe("A");
    expect(gradeFor(70)).toBe("B");
    expect(gradeFor(55)).toBe("C");
    expect(gradeFor(40)).toBe("D");
    expect(gradeFor(39)).toBe("F");
  });
});

describe("sample dataset sanity", () => {
  it("has 25 properties with complete fields", () => {
    const props = sampleData.properties as any[];
    expect(props.length).toBe(25);
    for (const p of props) {
      expect(p.price).toBeGreaterThan(0);
      expect(p.monthlyRent).toBeGreaterThan(0);
      expect(["residential", "commercial"]).toContain(p.propertyType);
      expect(p.neighborhood.fmrRent).toBeGreaterThan(0);
    }
  });

  it("produces a full spread of scores across the dataset", () => {
    const scores = (sampleData.properties as any[]).map((p) =>
      scoreProperty(
        {
          address: p.address, propertyType: p.propertyType, price: p.price,
          monthlyRent: p.monthlyRent, squareFeet: p.squareFeet, yearBuilt: p.yearBuilt,
          hoaMonthly: p.hoaMonthly, propertyTaxAnnual: p.propertyTaxAnnual,
          sources: { price: "prefilled", monthlyRent: "prefilled", squareFeet: "prefilled", yearBuilt: "prefilled", hoaMonthly: "prefilled", propertyTaxAnnual: "prefilled" },
        },
        { ...p.neighborhood, source: "sample" }
      ).total
    );
    expect(Math.min(...scores)).toBeLessThan(50);
    expect(Math.max(...scores)).toBeGreaterThan(70);
  });
});
