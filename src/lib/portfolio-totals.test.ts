// REQ-003: ポートフォリオサマリーは市場価格反映済みの保有データから算出する
import { describe, it, expect } from "vitest";
import { computePortfolioTotals } from "@/lib/portfolio-totals";
import type { HoldingData } from "@/types/api";

function usdStock(ticker: string, qty: number, avg: number, price: number): HoldingData {
  return {
    security: { ticker, name: ticker, type: "stock", currency: "USD" },
    totalQuantity: { value: qty, unit: "shares" },
    weightedAveragePrice: { amount: avg, currency: "USD" },
    currentPrice: { amount: price, currency: "USD" },
  };
}

describe("computePortfolioTotals", () => {
  it("市場価格反映済みの現在値で評価額・損益を通貨別に集計する", () => {
    const totals = computePortfolioTotals([
      usdStock("ANT", 10, 83, 110.76),
      usdStock("SPCX", 4, 135, 137.5),
    ]);

    expect(totals.totalValueUSD).toBeCloseTo(1657.6, 6);
    expect(totals.totalCostUSD).toBeCloseTo(1370, 6);
    expect(totals.gainLossUSD).toBeCloseTo(287.6, 6);
    expect(totals.totalValueJPY).toBe(0);
  });

  it("投資信託は1万口あたりの基準価額として計算する", () => {
    const totals = computePortfolioTotals([
      {
        security: { ticker: "F", name: "F", type: "mutualFund", currency: "JPY" },
        totalQuantity: { value: 20000, unit: "units" },
        weightedAveragePrice: { amount: 10000, currency: "JPY" },
        currentPrice: { amount: 12000, currency: "JPY" },
      },
    ]);

    expect(totals.totalValueJPY).toBe(24000);
    expect(totals.totalCostJPY).toBe(20000);
    expect(totals.gainLossJPY).toBe(4000);
  });

  it("価格未取得(0以下)の銘柄は評価額・取得額の双方から除外し件数を返す", () => {
    const totals = computePortfolioTotals([
      usdStock("ANT", 10, 83, 0),
      usdStock("SPCX", 4, 135, 137.5),
    ]);

    expect(totals.totalValueUSD).toBe(550);
    expect(totals.totalCostUSD).toBe(540);
    expect(totals.gainLossUSD).toBe(10);
    expect(totals.priceUnavailableCount).toBe(1);
  });
});
