export interface PropertyRankingInput {
  views: number;
  uniqueVisitors: number;
  bookingStarts: number;
  bookings: number;
  completedBookings?: number;
  cancelledBookings?: number;
  noShowBookings?: number;
  averageRating?: number;
  reviewCount?: number;
  createdAt: Date | string | number;
}
export interface RankedSignal {
  score: number;
  demandScore: number;
  conversionScore: number;
  reviewScore: number;
  reliabilityScore: number;
  freshnessScore: number;
  exposureScore: number;
}
export function scoreProperty(input: PropertyRankingInput, maxViews: number, now = Date.now()): RankedSignal {
  const views = Math.max(0, Number.isFinite(input.views) ? input.views : 0);
  const starts = Math.max(0, Number.isFinite(input.bookingStarts) ? input.bookingStarts : 0);
  const bookings = Math.max(0, Number.isFinite(input.bookings) ? input.bookings : 0);
  const reviewCount = Math.max(0, input.reviewCount ?? 0);
  const averageRating = Math.min(5, Math.max(0, input.averageRating ?? 4.2));
  const completed = Math.max(0, input.completedBookings ?? 0);
  const cancelled = Math.max(0, input.cancelledBookings ?? 0);
  const noShows = Math.max(0, input.noShowBookings ?? 0);
  const reliabilitySample = completed + cancelled + noShows;
  const demandScore = maxViews > 0 ? Math.log1p(views) / Math.log1p(maxViews) : 0;
  const conversionScore = starts > 0 ? Math.min(1, bookings / starts) : 0;
  const reviewScore = ((averageRating * reviewCount) + (4.2 * 5)) / (reviewCount + 5) / 5;
  // No historical data is neutral, not a penalty. No-shows carry a higher operational cost.
  const reliabilityScore = reliabilitySample > 0
    ? Math.max(0, Math.min(1, (completed - cancelled - noShows * 1.5 + reliabilitySample) / (2.5 * reliabilitySample)))
    : 0.8;
  const createdAt = input.createdAt instanceof Date ? input.createdAt.getTime() : new Date(input.createdAt).getTime();
  const ageDays = Number.isFinite(createdAt) ? Math.max(0, (now - createdAt) / 86400000) : 90;
  const freshnessScore = Math.max(0, 1 - Math.min(1, ageDays / 90));
  const exposureScore = 1 / Math.sqrt(views + 1);
  const score = demandScore * .30 + conversionScore * .25 + reviewScore * .20 + reliabilityScore * .15 + freshnessScore * .07 + exposureScore * .03;
  return {
    score: Math.round(score * 10000) / 100,
    demandScore, conversionScore, reviewScore, reliabilityScore, freshnessScore, exposureScore,
  };
}
export function rankProperties<T extends PropertyRankingInput>(items: T[], now = Date.now()): Array<T & { ranking: RankedSignal }> {
  const maxViews = Math.max(0, ...items.map(item => Math.max(0, item.views || 0)));
  return items.map(item => ({ ...item, ranking: scoreProperty(item, maxViews, now) }))
    .sort((a, b) => b.ranking.score - a.ranking.score || b.views - a.views ||
      new Date(b.createdAt instanceof Date ? b.createdAt.getTime() : b.createdAt).getTime() -
      new Date(a.createdAt instanceof Date ? a.createdAt.getTime() : a.createdAt).getTime());
}
