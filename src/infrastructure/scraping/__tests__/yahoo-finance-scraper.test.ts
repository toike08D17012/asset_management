import { describe, it, expect, vi, afterEach } from "vitest";
import {
  normalizeYahooSymbol,
  toGoogleFinanceSymbol,
  parseYahooJapanHtml,
  extractPreloadedState,
  parseYahooJapanFundReferenceInformationDividendYield,
  parseGoogleFinanceDividendYieldFromHtml,
  tryFillMissingStockDividendYield,
  extractYahooSymbolsFromSearchHtml,
  rankYahooSymbolsByQueryFromSearchHtml,
  parseYahooChartPrice,
  fetchYahooChartPrice,
  shouldCacheMarketData,
} from "@/infrastructure/scraping/yahoo-finance-scraper";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("yahoo-finance-scraper", () => {
  it("日本株コードをYahoo形式に変換する", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "7203",
      currency: "JPY",
      securityType: "stock",
    });

    expect(symbol).toBe("7203.T");
  });

  it("米国株ティッカーはそのまま使う", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "vym",
      currency: "USD",
      securityType: "stock",
    });

    expect(symbol).toBe("VYM");
  });

  it("アプリ独自投信ティッカーはYahoo対象外", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "FUND-ABC",
      currency: "JPY",
      securityType: "mutualFund",
    });

    expect(symbol).toBeNull();
  });

  it("投資信託の日本語名は直接シンボルにしない", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "ｅＭＡＸＩＳ　Ｓｌｉｍ　全世界株式（オール・カントリー）",
      currency: "JPY",
      securityType: "mutualFund",
    });

    expect(symbol).toBeNull();
  });

  it("投資信託コードらしい値はそのまま使う", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "0331418A",
      currency: "JPY",
      securityType: "mutualFund",
    });

    expect(symbol).toBe("0331418A");
  });

  it("既知の投資信託(欧州)は正式名称からシンボルを確定できる", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "SBI-EU-DIV",
      name: "ＳＢＩ欧州高配当株式（分配）ファンド（年４回決算型）",
      currency: "JPY",
      securityType: "mutualFund",
    });

    expect(symbol).toBe("8931C242");
  });

  it("既知の投資信託(日本)は正式名称からシンボルを確定できる", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "SBI-JPN-DIV",
      name: "ＳＢＩ日本高配当株式（分配）ファンド（年４回決算型）",
      currency: "JPY",
      securityType: "mutualFund",
    });

    expect(symbol).toBe("8931123C");
  });

  it("未知の投資信託擬似ティッカーは検索に委譲する", () => {
    const symbol = normalizeYahooSymbol({
      ticker: "SBI-UNKNOWN",
      name: "ＳＢＩ未定義ファンド",
      currency: "JPY",
      securityType: "mutualFund",
    });

    expect(symbol).toBeNull();
  });

  it("Google Finance用シンボルを生成する", () => {
    const jp = toGoogleFinanceSymbol({
      ticker: "8306",
      currency: "JPY",
      securityType: "stock",
    });
    const us = toGoogleFinanceSymbol({
      ticker: "MSFT",
      currency: "USD",
      securityType: "stock",
    });

    expect(jp).toBe("8306:TYO");
    expect(us).toBe("MSFT");
  });

  it("Yahoo!ファイナンス日本版HTMLから業種と配当利回りを抽出できる", () => {
    const html = `
      <html><head></head><body>
      <script>
      window.__PRELOADED_STATE__ = {
        "mainStocksPriceBoard": {
          "priceBoard": {
            "industry": { "industryName": "輸送用機器" },
            "shareDividendYield": 2.52
          }
        }
      };
      </script>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.sector).toBe("輸送用機器");
    expect(parsed?.dividendYield).toBeCloseTo(0.0252, 6);
  });

  it("新版Yahoo!ファイナンスHTMLのindustryNameリンクから業種を抽出できる", () => {
    const html = `
      <html><body>
        <div class="_CommonPriceBoard__mainHeader_1g7gt_6 target_modules">
          <span class="_CommonPriceBoard__code_1g7gt_11">7203</span>
          <a href="/search/qi/?ids=3700" class="_CommonPriceBoard__industryName_1g7gt_14">輸送用機器</a>
        </div>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.sector).toBe("輸送用機器");
  });

  it("プロフィール業種分類テーブルから業種を抽出できる", () => {
    const html = `
      <html><body>
        <table>
          <tr>
            <th>業種分類</th>
            <td><a href="https://finance.yahoo.co.jp/search/qi?ids=3700">輸送用機器</a></td>
          </tr>
        </table>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.sector).toBe("輸送用機器");
  });

  it("新版Yahoo!ファイナンスRSCペイロードから配当利回りを抽出できる", () => {
    // self.__next_f.push 内の JSON エスケープ形式 (\"key\":{...\"value\":\"3.14\"...})
    const html = String.raw`<html><body><script>self.__next_f.push([1,"30:[{\"indicators\":{\"shareDividendYield\":{\"name\":\"配当利回り\",\"value\":\"3.14\",\"suffix\":\"%\"}}}]"])</script></body></html>`;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.dividendYield).toBeCloseTo(0.0314, 6);
  });

  it("新版Yahoo!ファイナンスRSCペイロードのpreviousPriceから株価を抽出できる", () => {
    const html = String.raw`<html><body><script>self.__next_f.push([1,"30:[{\"indicators\":{\"previousPrice\":{\"name\":\"前日終値\",\"value\":\"3,112\"},\"shareDividendYield\":{\"name\":\"配当利回り\",\"value\":\"3.14\",\"suffix\":\"%\"}}}]"])</script></body></html>`;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.currentPrice).toBe(3112);
    expect(parsed?.dividendYield).toBeCloseTo(0.0314, 6);
  });

  it("1%未満の配当利回りもパーセントとして正規化できる", () => {
    const html = `
      <html><head></head><body>
      <script>
      window.__PRELOADED_STATE__ = {
        "mainStocksPriceBoard": {
          "priceBoard": {
            "shareDividendYield": 0.59
          }
        }
      };
      </script>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.dividendYield).toBeCloseTo(0.0059, 6);
  });

  it("投資信託ページ相当のHTMLから基準価額を抽出できる", () => {
    const html = `
      <html><body>
        <script>
          window.__SOME_STATE__ = {
            "fundDetail": {
              "standardPrice": "13,682",
              "distributionYield": 3.21
            }
          };
        </script>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.currentPrice).toBe(13682);
    expect(parsed?.dividendYield).toBeCloseTo(0.0321, 6);
  });

  it("投資信託ページで直近分配金と決算頻度から分配利回りを推定できる", () => {
    const html = `
      <html><body>
        <div>基準価額 16,417円</div>
        <div>決算頻度（年） 4回</div>
        <div>直近分配金 140円</div>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.currentPrice).toBe(16417);
    expect(parsed?.dividendYield).toBeCloseTo((140 * 4) / 16417, 6);
  });

  it("スクリプト構造が変わっても本文テキストから基準価額を抽出できる", () => {
    const html = `
      <html><body>
        <div>基準価額 14,321円</div>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.currentPrice).toBe(14321);
  });

  it("全角数字+円表記の基準価額を抽出できる", () => {
    const html = `
      <html><body>
        <script>
          window.__ANY_STATE__ = {
            "fundDetail": {
              "standardPrice": "３３,３６６円"
            }
          };
        </script>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.currentPrice).toBe(33366);
  });

  it("投資信託のPRELOADED_STATEでは fundPrices.price を優先する", () => {
    const html = `
      <html><body>
        <script>
          window.__PRELOADED_STATE__ = {
            "mainCurrencyRateCalculation": { "price": "1" },
            "mainFundPriceBoard": {
              "fundPrices": {
                "price": "33,366"
              }
            }
          };
        </script>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.currentPrice).toBe(33366);
  });

  it("PRELOADED_STATEは末尾セミコロンなしでも抽出できる", () => {
    const html = `
      <html><body>
        <script>
          window.__PRELOADED_STATE__ = {
            "mainFundPriceBoard": {
              "fundPrices": {
                "price": "13,547"
              }
            }
          }
        </script>
      </body></html>
    `;

    const state = extractPreloadedState(html);

    expect(state).not.toBeNull();
    expect(state?.mainFundPriceBoard?.fundPrices?.price).toBe("13,547");
  });

  it("投資信託のPRELOADED_STATEから直近分配金と決算頻度で分配利回りを算出できる", () => {
    const html = `
      <html><body>
        <script>
          window.__PRELOADED_STATE__ = {
            "mainFundPriceBoard": {
              "fundPrices": {
                "price": "13,547"
              }
            },
            "mainFundDetail": {
              "items": {
                "settlementFrequency": "4",
                "recentDividend": "170"
              }
            }
          }
        </script>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).not.toBeNull();
    expect(parsed?.currentPrice).toBe(13547);
    expect(parsed?.dividendYield).toBeCloseTo((170 * 4) / 13547, 6);
  });

  it("投信参照情報APIの分配金利回りを正規化して取得できる", () => {
    const normalized = parseYahooJapanFundReferenceInformationDividendYield({
      settlementAndDividend: {
        dividendYield: "4.79",
      },
    });

    expect(normalized).toBeCloseTo(0.0479, 6);
  });

  it("投信参照情報APIのネスト形式でも分配金利回りを取得できる", () => {
    const normalized = parseYahooJapanFundReferenceInformationDividendYield({
      referenceInformation: {
        settlementAndDividend: {
          dividendYield: 5.01,
        },
      },
    });

    expect(normalized).toBeCloseTo(0.0501, 6);
  });

  it("Google Finance HTMLからDividend yieldを抽出して比率化できる", () => {
    const html = `
      <html><body>
        <div>Dividend yield</div>
        <div>2.31%</div>
      </body></html>
    `;

    const parsed = parseGoogleFinanceDividendYieldFromHtml(html);

    expect(parsed).toBeCloseTo(0.0231, 6);
  });

  it("Google Finance HTMLから配当利回り(日本語表記)を抽出できる", () => {
    const html = `
      <html><body>
        <div>配当利回り</div>
        <div>０.８５％</div>
      </body></html>
    `;

    const parsed = parseGoogleFinanceDividendYieldFromHtml(html);

    expect(parsed).toBeCloseTo(0.0085, 6);
  });

  it("数値以外の currentPrice 文字列を価格として誤抽出しない", () => {
    const html = `
      <html><body>
        <script>
          window.__ANY_STATE__ = {
            "fundDetail": {
              "currentPrice": "1年"
            }
          };
        </script>
      </body></html>
    `;

    const parsed = parseYahooJapanHtml(html);

    expect(parsed).toBeNull();
  });

  it("検索結果HTMLからYahooシンボル候補を抽出できる", () => {
    const html = `
      <html><body>
        <a href="/quote/0331418A">オルカン</a>
        <a href="https://finance.yahoo.co.jp/quote/7203.T/">トヨタ</a>
        <a href="/quote/0331418A/history">重複</a>
      </body></html>
    `;

    const symbols = extractYahooSymbolsFromSearchHtml(html);

    expect(symbols).toEqual(["0331418A", "7203.T"]);
  });

  it("検索結果は正式名称一致を優先してシンボル候補を並べる", () => {
    const query = "ＳＢＩ欧州高配当株式（分配）ファンド（年４回決算型）";
    const html = `
      <html><body>
        <a href="/quote/9999A111">ＳＢＩ米国高配当株式（分配）ファンド（年４回決算型）</a>
        <a href="/quote/8931C242">ＳＢＩ欧州高配当株式（分配）ファンド（年４回決算型）</a>
        <a href="/quote/1111B222">ＳＢＩ日本高配当株式（分配）ファンド（年４回決算型）</a>
      </body></html>
    `;

    const symbols = rankYahooSymbolsByQueryFromSearchHtml(html, query);

    expect(symbols[0]).toBe("8931C242");
  });

  it("個別株で配当欠損時はYahooスクレイピングで補完し、Googleへはフォールバックしない", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          `
          <html><body><script>
          window.__PRELOADED_STATE__ = {
            "mainStocksPriceBoard": {
              "priceBoard": {
                "industry": { "industryName": "輸送用機器" },
                "shareDividendYield": 2.34,
                "price": 3000
              }
            }
          };
          </script></body></html>
          `,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      );

    const result = await tryFillMissingStockDividendYield(
      {
        ticker: "7203",
        currency: "JPY",
        securityType: "stock",
      },
      {
        sector: "自動車",
        dividendYield: null,
        currentPrice: 3000,
        yahooSymbol: "7203.T",
        googleSymbol: "7203:TYO",
      },
      "7203.T",
      "7203:TYO",
    );

    expect(result?.dividendYield).toBeCloseTo(0.0234, 6);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain("finance.yahoo.co.jp/quote/");
  });

  it("個別株でYahooでも配当取得できない場合はGoogleにフォールバックする", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          `
          <html><body><script>
          window.__PRELOADED_STATE__ = {
            "mainStocksPriceBoard": {
              "priceBoard": {
                "industry": { "industryName": "輸送用機器" },
                "price": 3000
              }
            }
          };
          </script></body></html>
          `,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          `
          <html><body>
            <div>Dividend yield</div>
            <div>1.11%</div>
          </body></html>
          `,
          { status: 200, headers: { "Content-Type": "text/html" } },
        ),
      );

    const result = await tryFillMissingStockDividendYield(
      {
        ticker: "7203",
        currency: "JPY",
        securityType: "stock",
      },
      {
        sector: "自動車",
        dividendYield: null,
        currentPrice: 3000,
        yahooSymbol: "7203.T",
        googleSymbol: "7203:TYO",
      },
      "7203.T",
      "7203:TYO",
    );

    expect(result?.dividendYield).toBeCloseTo(0.0111, 6);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstUrl = String(fetchMock.mock.calls[0]?.[0]);
    const secondUrl = String(fetchMock.mock.calls[1]?.[0]);
    expect(firstUrl).toContain("finance.yahoo.co.jp/quote/");
    expect(secondUrl).toContain("google.com/finance/quote/");
  });

  it("個別株以外は配当補完を行わずそのまま返す", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const baseData = {
      sector: "投資信託",
      dividendYield: null,
      currentPrice: 10000,
      yahooSymbol: "8931123C",
      googleSymbol: "SBI-JPN-DIV",
    } as const;

    const result = await tryFillMissingStockDividendYield(
      {
        ticker: "SBI-JPN-DIV",
        name: "ＳＢＩ日本高配当株式（分配）ファンド（年４回決算型）",
        currency: "JPY",
        securityType: "mutualFund",
      },
      baseData,
      "8931123C",
      "SBI-JPN-DIV",
    );

    expect(result).toEqual(baseData);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// REQ-002: 市場価格反映（v8 chart API / 失敗キャッシュ抑止）
describe("v8 chart API による価格取得", () => {
  it("chart レスポンスの meta.regularMarketPrice を価格として抽出する", () => {
    expect(
      parseYahooChartPrice({ chart: { result: [{ meta: { regularMarketPrice: 110.76 } }] } }),
    ).toBe(110.76);
  });

  it("価格が欠損・0以下・不正な場合は null を返す", () => {
    expect(parseYahooChartPrice(null)).toBeNull();
    expect(parseYahooChartPrice({ chart: { result: [] } })).toBeNull();
    expect(parseYahooChartPrice({ chart: { result: [{ meta: { regularMarketPrice: 0 } }] } })).toBeNull();
    expect(parseYahooChartPrice({ chart: { result: null, error: { code: "Not Found" } } })).toBeNull();
  });

  it("v8 chart エンドポイントを呼び出して価格を返す", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 3012.5 } }] } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const price = await fetchYahooChartPrice("7203.T");

    expect(price).toBe(3012.5);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/v8/finance/chart/7203.T");
  });

  it("HTTPエラー・通信例外時は null を返す", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockRejectedValueOnce(new Error("network"));

    expect(await fetchYahooChartPrice("XXXX")).toBeNull();
    expect(await fetchYahooChartPrice("XXXX")).toBeNull();
  });
});

describe("市場データのメモリキャッシュ可否", () => {
  const base = { sector: null, dividendYield: null, yahooSymbol: "ANT", googleSymbol: "ANT" };

  it("価格が取得できた結果はキャッシュする", () => {
    expect(shouldCacheMarketData({ ...base, currentPrice: 110.76 })).toBe(true);
  });

  it("取得失敗(null)や価格欠損の結果はキャッシュしない", () => {
    expect(shouldCacheMarketData(null)).toBe(false);
    expect(shouldCacheMarketData({ ...base, currentPrice: null })).toBe(false);
  });
});
