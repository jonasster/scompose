const pad = (n: number, width = 2) => String(Math.floor(n)).padStart(width, '0');

/** SCORM 1.2 CMITimespan: HHHH:MM:SS.SS */
export function scorm12Duration(ms: number): string {
  const cs = Math.round(Math.max(0, ms) / 10); // integer hundredths avoid float drift
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const hundredths = cs % 100;
  return `${pad(Math.min(h, 9999), 4)}:${pad(m)}:${pad(s)}.${pad(hundredths)}`;
}

/** SCORM 2004 timeinterval (ISO 8601 duration): PT#H#M#.##S */
export function scorm2004Duration(ms: number): string {
  const totalSeconds = Math.max(0, ms) / 1000;
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.round((totalSeconds % 60) * 100) / 100;
  return `PT${h}H${m}M${s}S`;
}

/** SCORM 1.2 CMITime: HH:MM:SS */
export function scorm12Time(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** SCORM 2004 time (second precision, no timezone keeps the LMS happy). */
export function scorm2004Timestamp(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}
