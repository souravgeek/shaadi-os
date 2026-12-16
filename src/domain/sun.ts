/**
 * Sunset time (local, IST) from latitude, longitude and date, using the NOAA solar position
 * approximation. Accurate to a couple of minutes, which is enough to plan a Maghrib break;
 * the mosque's own timetable is what families follow.
 */
export function sunsetIST(date: string, lat: number, lng: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const day = Math.floor((d.getTime() - start) / 86_400_000);
  const g = ((2 * Math.PI) / 365) * (day - 1);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const latR = (lat * Math.PI) / 180;
  const zenith = (90.833 * Math.PI) / 180;
  const ha = Math.acos(Math.cos(zenith) / (Math.cos(latR) * Math.cos(decl)) - Math.tan(latR) * Math.tan(decl));
  const sunsetUTCmin = 720 - 4 * (lng - (ha * 180) / Math.PI) - eqtime;
  const ist = Math.round(sunsetUTCmin + 330);
  return `${String(Math.floor(ist / 60)).padStart(2, "0")}:${String(ist % 60).padStart(2, "0")}`;
}
