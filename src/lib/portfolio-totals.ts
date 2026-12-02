// ============================================================
// Portfolio Totals
// REQ-003: サマリーは保有一覧と同じ（市場価格反映済み）現在値で算出する
// ============================================================

import type { HoldingData } from "@/types/api";
import { getMutualFundDivisor } from "@/lib/format";

export interface PortfolioTotals {
  readonly totalValueJPY: number;
  readonly totalValueUSD: number;
  readonly totalCostJPY: number;
  readonly totalCostUSD: number;
  readonly gainLossJPY: number;
  readonly gainLossUSD: number;
  /** 価格未取得のため集計から除外した銘柄数 */
  readonly priceUnavailableCount: number;
}

export function computePortfolioTotals(holdings: readonly HoldingData[]): PortfolioTotals {
  let totalValueJPY = 0;
  let totalValueUSD = 0;
  let totalCostJPY = 0;
  let totalCostUSD = 0;
  let priceUnavailableCount = 0;

  for (const h of holdings) {
    const price = h.currentPrice?.amount ?? 0;
    if (!(price > 0)) {
      // 価格不明の銘柄を0円評価すると損益が大きく歪むため除外する
      priceUnavailableCount += 1;
      continue;
    }

    const qty = h.totalQuantity?.value ?? h.quantity?.value ?? 0;
    const avgPrice = h.weightedAveragePrice?.amount ?? h.averagePurchasePrice?.amount ?? 0;
    const divisor = getMutualFundDivisor(h.security.type);
    const value = (qty * price) / divisor;
    const cost = (qty * avgPrice) / divisor;

    if (h.security.currency === "JPY") {
      totalValueJPY += value;
      totalCostJPY += cost;
    } else {
      totalValueUSD += value;
      totalCostUSD += cost;
    }
  }

  return {
    totalValueJPY,
    totalValueUSD,
    totalCostJPY,
    totalCostUSD,
    gainLossJPY: totalValueJPY - totalCostJPY,
    gainLossUSD: totalValueUSD - totalCostUSD,
    priceUnavailableCount,
  };
}
