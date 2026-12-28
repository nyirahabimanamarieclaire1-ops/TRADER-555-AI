import { GoogleGenAI } from '@google/genai';
import type { AIAnalysisReport, Candle, DataQuality, IndicatorSnapshot, InstrumentSpec, Timeframe } from '../src/shared/types.ts';
import { computeIndicatorSnapshot } from '../src/shared/indicators.ts';
import { roundMoney } from '../src/shared/riskEngine.ts';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildDeterministicBaseline(
  spec: InstrumentSpec,
  timeframe: Timeframe,
  candles: Candle[],
  ind: IndicatorSnapshot,
) {
  const last = candles[candles.length - 1]?.close ?? spec.basePrice;
  const atr = ind.atr14 ?? last * (spec.volatilityPct / 100) * 0.5;
  let score = 0;
  const reasons: string[] = [];

  if (ind.ema9 !== null && ind.ema20 !== null) {
    if (ind.ema9 > ind.ema20) { score += 1; reasons.push(`EMA(9) ${ind.ema9} > EMA(20) ${ind.ema20}`); }
    else { score -= 1; reasons.push(`EMA(9) ${ind.ema9} < EMA(20) ${ind.ema20}`); }
  }
  if (ind.ema20 !== null && ind.ema50 !== null) {
    if (ind.ema20 > ind.ema50) { score += 1; reasons.push(`EMA(20) > EMA(50) uptrend bias`); }
    else { score -= 1; reasons.push(`EMA(20) < EMA(50) downtrend bias`); }
  }
  if (ind.rsi14 !== null) {
    if (ind.rsi14 < 34) { score += 1; reasons.push(`RSI(14) oversold at ${ind.rsi14}`); }
    else if (ind.rsi14 > 66) { score -= 1; reasons.push(`RSI(14) overbought at ${ind.rsi14}`); }
    else reasons.push(`RSI(14) neutral at ${ind.rsi14}`);
  }
  if (ind.macd.histogram !== null) {
    if (ind.macd.histogram > 0) { score += 1; reasons.push(`Positive MACD histogram (${ind.macd.histogram})`); }
    else { score -= 1; reasons.push(`Negative MACD histogram (${ind.macd.histogram})`); }
  }

  const action = score >= 2 ? 'BUY' : score <= -2 ? 'SELL' : 'HOLD';
  const slDist = Math.max(atr * 1.5, last * 0.005);
  const tpDist = slDist * 2.1;
  const stopLoss = action === 'SELL' ? last + slDist : Math.max(spec.pipSize, last - slDist);
  const takeProfit = action === 'SELL' ? Math.max(spec.pipSize, last - tpDist) : last + tpDist;

  return {
    last,
    atr,
    action,
    stopLoss: roundMoney(stopLoss, spec.decimals),
    takeProfit: roundMoney(takeProfit, spec.decimals),
    riskReward: 2.1,
    reasons,
  };
}

/**
 * Generates a structured AI analytical report grounded strictly in calculated indicators
 * via Gemini Interactions API (`ai.interactions.create`, model `gemini-helium`).
 * Propagates real errors — never masks missing API key or upstream failure with fake AI output.
 */
export async function generateGeminiAnalysis(
  spec: InstrumentSpec,
  timeframe: Timeframe,
  candles: Candle[],
  dataSource: string,
  dataQuality: DataQuality,
): Promise<AIAnalysisReport> {
  const ind = computeIndicatorSnapshot(candles, spec.decimals);
  const baseline = buildDeterministicBaseline(spec, timeframe, candles, ind);

  const ai = createGeminiClient();

  const prompt = [
    `Analyze ${spec.symbol} (${spec.name}, category: ${spec.marketCategory}, timeframe: ${timeframe}).`,
    `Data source: ${dataSource} (${dataQuality}). Candle count: ${candles.length}.`,
    `Latest close price: ${baseline.last}.`,
    `Calculated indicators (ground truth — do NOT invent different numbers):`,
    JSON.stringify({
      ema9: ind.ema9, ema20: ind.ema20, ema50: ind.ema50, sma50: ind.sma50,
      rsi14: ind.rsi14, macd: ind.macd, stochastic: ind.stochastic,
      cci20: ind.cci20, williamsR14: ind.williamsR14, atr14: ind.atr14,
      bollinger: ind.bollinger, adx14: ind.adx14, obv: ind.obv, vwap: ind.vwap,
      supportLevels: ind.supportLevels, resistanceLevels: ind.resistanceLevels,
      trend: ind.trendClassification, momentum: ind.momentumClassification, volatility: ind.volatilityClassification,
    }),
    `Suggested baseline reference levels: entry=${baseline.last}, stopLoss=${baseline.stopLoss}, takeProfit=${baseline.takeProfit}.`,
    `Return strict JSON matching the requested schema. Never promise guaranteed profits. Clearly note invalidation conditions and risk observations.`,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: 'You are TRADER 555 AI, an institutional quantitative market analyst. Base every claim strictly on the supplied mathematical indicator values. Never guarantee profits. Keep prose concise and objective.',
    input: prompt,
    store: false,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['BUY', 'SELL', 'HOLD'] },
          confidence: { type: 'number', description: 'Confidence score 10 to 90 based strictly on indicator confluence.' },
          trendStrength: { type: 'string' },
          detectedSummary: { type: 'string' },
          supportingIndicators: { type: 'array', items: { type: 'string' } },
          marketConditions: { type: 'string' },
          invalidation: { type: 'string' },
          riskObservations: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: [
          'action', 'confidence', 'trendStrength', 'detectedSummary',
          'supportingIndicators', 'marketConditions', 'invalidation',
          'riskObservations', 'explanation',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty analytical response.');
  }

  const parsed = JSON.parse(rawText) as {
    action: 'BUY' | 'SELL' | 'HOLD';
    confidence: number;
    trendStrength: string;
    detectedSummary: string;
    supportingIndicators: string[];
    marketConditions: string;
    invalidation: string;
    riskObservations: string;
    explanation: string;
  };

  const action = parsed.action === 'BUY' || parsed.action === 'SELL' ? parsed.action : 'HOLD';
  const slDist = Math.max(baseline.atr * 1.5, baseline.last * 0.005);
  const tpDist = slDist * 2.1;
  const stopLoss = action === 'SELL'
    ? roundMoney(baseline.last + slDist, spec.decimals)
    : roundMoney(Math.max(spec.pipSize, baseline.last - slDist), spec.decimals);
  const takeProfit = action === 'SELL'
    ? roundMoney(Math.max(spec.pipSize, baseline.last - tpDist), spec.decimals)
    : roundMoney(baseline.last + tpDist, spec.decimals);

  return {
    symbol: spec.symbol,
    marketCategory: spec.marketCategory,
    timeframe,
    timestamp: new Date().toISOString(),
    dataSource,
    dataQuality,
    action,
    confidence: Math.max(10, Math.min(90, Math.round(parsed.confidence || 50))),
    entryPrice: baseline.last,
    stopLoss,
    takeProfit,
    riskReward: roundMoney(Math.abs(takeProfit - baseline.last) / Math.max(spec.pipSize, Math.abs(baseline.last - stopLoss)), 2),
    trend: ind.trendClassification,
    trendStrength: parsed.trendStrength,
    volatility: ind.volatilityClassification,
    momentum: ind.momentumClassification,
    supportLevels: ind.supportLevels,
    resistanceLevels: ind.resistanceLevels,
    detectedSummary: parsed.detectedSummary,
    supportingIndicators: parsed.supportingIndicators,
    marketConditions: parsed.marketConditions,
    invalidation: parsed.invalidation,
    riskObservations: parsed.riskObservations,
    explanation: parsed.explanation,
    indicators: ind,
  };
}
