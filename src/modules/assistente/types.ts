import type { NavRouteId } from '../../design/tokens';
import type { Cents } from '../../shared/utils/money';

export interface SeasonalWeekForecast {
  weekIndex: number;
  startDate: string;
  endDate: string;
  label: string;
  bookedRentalsCount: number;
  confirmedRevenueCents: Cents;
  pipelineQuotesCount: number;
  pipelineProjectedCents: Cents;
  seasonalBaselineCents: Cents;
  totalProjectedCents: Cents;
  demandLevel: 'baixa' | 'normal' | 'alta' | 'pico';
}

export interface AssistantActionItem {
  id: string;
  priority: 'alta' | 'media' | 'informativa';
  title: string;
  detail: string;
  impactText: string;
  route: NavRouteId;
}

export interface AbcCatalogSummary {
  productId: string;
  codigo: string;
  nome: string;
  estoqueTotal: number;
  rentalsCount: number;
  totalUnitsRented: number;
  revenueCents: Cents;
  sharePercent: number;
  abcClass: 'A' | 'B' | 'C';
  recommendation: string;
}

export interface WhatIfScenarioInput {
  extraTicketPercent: number; // -20 a +50
  convertQuotesPercent: number; // 0 a 100
  extraInventoryInvestCents: Cents;
  projectedMonthlyGainFromStockCents: Cents;
}

export interface WhatIfScenarioResult {
  baselineNext4WeeksCents: Cents;
  projectedNext4WeeksCents: Cents;
  deltaCents: Cents;
  paybackMonths: number | null;
  summary: string;
}

export interface OfflineQueryAnswer {
  question: string;
  headline: string;
  details: string[];
  suggestedRoute?: NavRouteId;
  suggestedRouteLabel?: string;
}

export interface AssistantSnapshot {
  generatedAtDate: string;
  forecast: SeasonalWeekForecast[];
  totalForecastCents: Cents;
  totalConfirmedCents: Cents;
  peakWeek: SeasonalWeekForecast | null;
  actions: AssistantActionItem[];
  abcCatalog: AbcCatalogSummary[];
  weeklyBookedCents: Cents;
  openQuotesCents: Cents;
  activeRentalsCount: number;
}
