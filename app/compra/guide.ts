const key = "cinemaflow:guide";

// A short-lived visual reminder, only for visitors coming from the optional preview.
export function saveGuide(url: string, labels: string[], until: number) {
  try {
    sessionStorage.removeItem(key);
    sessionStorage.setItem(key, JSON.stringify({url,labels,until}));
  } catch { /* Private browsing may disable storage. */ }
}

export function takeGuide(url: string): string[] {
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    const data = raw && JSON.parse(raw);
    if (data?.url === url && Number.isFinite(data.until) && data.until > Date.now() &&
      data.until <= Date.now() + 125000 && Array.isArray(data.labels) && data.labels.length <= 10 &&
      data.labels.every((v: unknown) => typeof v === "string" && /^[A-Z0-9 -]{1,16}$/i.test(v))) {
      return data.labels;
    }
  } catch { /* The official map remains usable without the reminder. */ }
  return [];
}
