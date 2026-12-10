type GTagParams = Record<string, unknown>;
type GTagFunction = (command: "event", eventName: string, params?: GTagParams) => void;

declare global {
  interface Window {
    gtag?: GTagFunction;
  }
}

export const trackEvent = (eventName: string, params?: GTagParams): void => {
  if (typeof window !== "undefined" && typeof window.gtag === "function") {
    window.gtag("event", eventName, params);
  }
};

export const trackLogin = (method: string) => trackEvent("login", { method });
export const trackViewItemList = (items: GTagParams[]) => trackEvent("view_item_list", { items });
export const trackViewItem = (item: GTagParams) => trackEvent("view_item", item);
export const trackSelectItem = (item: GTagParams) => trackEvent("select_item", item);
export const trackBeginCheckout = (params: GTagParams) => trackEvent("begin_checkout", params);
export const trackGenerateLead = (params: GTagParams) => trackEvent("generate_lead", params);
export const trackClickToCall = (params: GTagParams) => trackEvent("click_to_call", params);
export const trackClickEmail = (params: GTagParams) => trackEvent("click_email", params);
export const trackClickMap = (params: GTagParams) => trackEvent("click_map", params);
export const trackViewGallery = (params: GTagParams) => trackEvent("view_gallery", params);
export const trackSearchAvailability = (params: GTagParams) => trackEvent("search_availability", params);
export const trackSelectDate = (params: GTagParams) => trackEvent("select_date", params);
export const trackAddGuest = (params: GTagParams) => trackEvent("add_guest", params);
export const trackViewReviews = (params: GTagParams) => trackEvent("view_reviews", params);
export const trackVideoEngagement = (params: GTagParams) => trackEvent("video_engagement", params);
