// «Сегодня» по макету автора: расписание, две карточки погоды и нижние таблетки.
import { DESKTOP_MQ, PHONE_MQ } from "./theme.js";

export const TODAY_CSS = `
.nx-today-calendar { min-width: 0; border: 1px solid var(--border-strong); border-radius: 22px; padding: 22px; }
.nx-today-calendar-head, .nx-today-calendar-head > div { display: flex; align-items: center; gap: 10px; }
.nx-today-calendar-head { justify-content: space-between; margin-bottom: 20px; }
.nx-today-calendar-head h2 { font-size: 24px; color: var(--text); margin: 0; text-transform: capitalize; }
.nx-today-calendar-head button { font: inherit; color: var(--text); border: 1px solid var(--border-strong); background: transparent; padding: 9px 14px; border-radius: 14px; cursor: pointer; }
.nx-today-quick-note { display: none; }
.nx-sched-count { font-size: 13px; padding: 5px 16px; border-radius: 999px; background: var(--panel); color: var(--muted); }
.nx-sched-date { color: var(--muted); font-size: 16px; margin: 0 0 22px; text-transform: capitalize; }
.nx-sched-quick-add { display: flex; gap: 12px; align-items: center; justify-content: space-between; width: 100%; padding: 6px 6px 6px 20px; border: 1px solid var(--border-strong); border-radius: 999px; background: var(--panel); font: inherit; color: var(--muted); cursor: pointer; text-align: left; }
.nx-sched-quick-add strong { white-space: nowrap; border-radius: 999px; padding: 12px 24px; background: var(--action-mint); color: var(--on-accent); }
.nx-today-empty-icon { width: 80px; height: 74px; margin: 28px auto 0; display: grid; place-items: center; border-radius: 20px; background: color-mix(in srgb, var(--mint) 14%, transparent); }
.nx-dashboard-weather { border: 1px solid var(--border-strong); border-radius: 22px; padding: 26px; background: color-mix(in srgb, var(--panel-2) 28%, transparent); }
.nx-dashboard-weather header, .nx-dashboard-weather footer, .nx-dashboard-weather-tomorrow { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
.nx-dashboard-weather h2, .nx-today-quick-note h2 { font-size: 25px; margin: 0; color: var(--text); }
.nx-dashboard-weather button, .nx-today-quick-note header button { border: 0; background: none; font: inherit; font-size: 14px; color: var(--mint); cursor: pointer; padding: 6px 0; }
.nx-dashboard-weather header button { color: var(--muted); }
.nx-dashboard-weather-main { display: flex; gap: 24px; justify-content: space-between; align-items: center; margin: 30px 0; }
.nx-dashboard-weather-main > strong { font-size: clamp(54px, 5vw, 90px); line-height: 1.1; font-weight: 500; }
.nx-dashboard-weather-main h3 { font-size: 28px; margin: 0 0 10px; }
.nx-dashboard-weather p { color: var(--muted); }
.nx-dashboard-weather-tomorrow { border-top: 1px solid var(--border-strong); padding-top: 20px; margin-bottom: 16px; }
.nx-dashboard-weather-tomorrow strong { font-size: 46px; font-weight: 500; }
.nx-dashboard-weather-tomorrow > p { font-size: 13px; max-width: 48%; }
.nx-dashboard-weather footer { flex-wrap: wrap; font-size: 12px; }
.nx-today-quick-note header, .nx-today-quick-note h2 { display: flex; align-items: center; gap: 10px; }
.nx-today-quick-note header { justify-content: space-between; margin-bottom: 24px; }
.nx-today-quick-note form { display: flex; align-items: center; gap: 8px; padding: 6px; border: 1px solid var(--border-strong); border-radius: 999px; background: var(--panel); }
.nx-today-quick-note input { flex: 1; width: 0; min-width: 0; border: 0; background: none; color: var(--text); font: inherit; padding: 10px 12px; outline: none; }
.nx-today-quick-note form button { border: 0; border-radius: 999px; padding: 14px 28px; font: inherit; background: color-mix(in srgb, var(--mint) 18%, var(--panel)); color: var(--mint); cursor: pointer; }
.nx-today-quick-note p { color: var(--muted); font-size: 13px; margin-top: 22px; }
.nx-today-notes-icon { display: none; }
@media ${DESKTOP_MQ} {
  .nx-today-screen { padding: 44px 32px 48px !important; color: var(--text); }
  .nx-today-screen .nx-media-grid { grid-template-columns: minmax(0, 1188px) !important; justify-content: start; }
  .nx-today-screen .nx-media-main { zoom: 1; }
  .nx-today-screen .nx-page-title { font-size: 64px !important; font-weight: 700 !important; line-height: 1.1 !important; }
  .nx-today-screen .nx-page-gap { height: 78px !important; }

  .nx-today-screen .nx-today-grid,
  .nx-today-screen .nx-today-grid.is-fc {
    grid-template-columns: minmax(0, 1.32fr) minmax(0, 1fr) !important;
    grid-template-rows: minmax(300px, auto) minmax(180px, auto) auto !important;
    gap: 24px 44px !important; margin-right: 0; transition: none;
  }
  .nx-today-screen :is(.nx-sched, .nx-weather) {
    border-radius: 32px !important;
    border: 1px solid color-mix(in srgb, var(--text) 28%, transparent) !important;
    --g-alpha: 0.2; --g-blur: 14px; --g-rim: 0.45; --g-depth: 0.3;
  }
  .nx-today-screen :is(.nx-sched, .nx-weather).nx-glass::before { padding: 0.5px; }
  .nx-today-screen .nx-sched { padding: 28px 40px 36px !important; min-width: 0; }
  .nx-today-screen .nx-sched-head { font-size: 24px !important; margin-bottom: 22px !important; min-height: 42px; }
  .nx-today-screen .nx-sched-add-top { min-height: 42px; padding: 8px 16px !important; --g-alpha: 0.05; --g-depth: 0.15; --g-rim: 0.2; }
  .nx-today-screen :is(.nx-sched-add-top, .nx-sched-tools > button, .nx-today-pill) { color: var(--text) !important; border: 1px solid color-mix(in srgb, var(--text) 35%, transparent) !important; }
  .nx-today-screen .nx-day-strip { margin-bottom: 14px !important; }
  .nx-today-screen .nx-day-chip {
    box-sizing: border-box; flex: 0 0 calc((100% - 48px) / 7); min-width: 62px !important;
    display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative;
    height: 80px; padding: 4px 6px 12px !important; border-radius: 20px !important;
  }
  .nx-today-screen .nx-day-num { font-size: 36px !important; line-height: 1 !important; }
  .nx-today-screen .nx-day-chip[aria-selected="false"] { border-color: color-mix(in srgb, var(--text) 35%, transparent) !important; }
  .nx-today-screen .nx-day-chip[aria-selected="true"] .nx-day-num { font-size: 44px !important; line-height: 1; font-weight: 700 !important; }
  .nx-today-screen .nx-day-dot { position: absolute; bottom: 5px; left: calc(50% - 2px); }
  .nx-today-screen .nx-sched-tools > button { min-height: 46px; font-weight: 600; }
  .nx-today-screen .nx-today-empty { padding-top: 0; }
  .nx-today-screen .nx-today-empty > div { padding: 26px 0 !important; }
  .nx-today-screen .nx-today-empty > div > div:first-of-type { font-size: 21px !important; font-weight: 500 !important; }

  .nx-today-screen .nx-weather { padding: 26px 32px !important; height: 100%; }
  .nx-today-screen .nx-today-now { align-self: stretch; min-width: 0; }
  .nx-today-screen .nx-weather-head { grid-template-columns: auto minmax(0, 1fr) auto !important; grid-template-areas: "title city date" !important; gap: 10px !important; }
  .nx-today-screen .nx-weather-title { font-size: 24px !important; font-weight: 650; gap: 10px !important; white-space: nowrap; }
  .nx-today-screen .nx-weather-title > svg { width: 24px; height: 24px; flex-shrink: 0; }
  .nx-today-screen .nx-weather-city { margin-top: 0 !important; font-size: 16px !important; }
  .nx-today-screen :is(.nx-weather-pin, .nx-weather-note, .nx-weather-details) { display: none !important; }
  .nx-today-screen .nx-weather-head > :is([role="dialog"], .nx-city-picker) { grid-column: 1 / -1; grid-row: 2; }
  .nx-today-screen .nx-weather-body { justify-content: center !important; }
  .nx-today-screen .nx-weather-main { gap: 20px !important; margin-top: 12px !important; }
  .nx-today-screen .nx-weather-condition { font-size: 28px !important; line-height: 1.2; overflow-wrap: anywhere; }
  .nx-today-screen .nx-weather-feels { font-size: 18px !important; line-height: 1.35; }
  .nx-today-screen .nx-weather-summary { min-width: 0; }
  .nx-today-screen .nx-today-now .nx-weather-main { flex-direction: column; align-items: stretch !important; gap: 6px !important; }
  .nx-today-screen .nx-today-now .nx-temp { align-self: center; padding-right: 36px !important; }
  .nx-today-screen .nx-today-now .nx-temp-fold { top: -18px !important; bottom: -6px !important; }
  .nx-today-screen .nx-today-next .nx-weather-main { justify-content: center; }
  .nx-today-screen .nx-today-now .nx-temp > span:first-of-type { font-size: 104px !important; }
  .nx-today-screen .nx-today-now .nx-temp > span:last-of-type { font-size: 58px !important; color: var(--muted); }
  .nx-today-screen .nx-weather-footer { margin-top: 4px !important; }
  .nx-today-screen .nx-today-weather-status { flex-wrap: wrap; }
  .nx-today-screen .nx-today-weather-update:not(.is-alert) { display: none; }
  .nx-today-screen .nx-today-weather-status .nx-weather-attr { margin-left: auto; }
  .nx-today-screen .nx-today-next .nx-temp > span:first-of-type { font-size: 64px !important; }
  .nx-today-screen .nx-today-next .nx-weather-title { font-size: 23px !important; }
  .nx-today-screen .nx-today-next .nx-weather-head { grid-template-columns: minmax(0, 1fr) auto !important; grid-template-areas: "title date" !important; }

  .nx-today-screen .nx-today-pill { min-height: 76px; margin-top: 4px; font-size: 20px !important; font-weight: 700; --g-alpha: 0.12; --g-depth: 0.15; --g-rim: 0.2; }
  .nx-today-screen .nx-notepad-entry { border-color: color-mix(in srgb, var(--mint) 45%, transparent) !important; }
  .nx-today-screen .nx-today-notes-label { display: inline-flex; align-items: center; gap: 12px; }
  .nx-today-screen .nx-today-notes-icon { display: flex; }
  .nx-today-screen .nx-notepad-entry > span:last-child svg { display: none; }
  .nx-today-screen .nx-fc-chev { opacity: 0.6; }
  /* Прогноз раскрывается под кнопкой: расписание сохраняет свою ширину. */
  .nx-today-screen .nx-fc-inline { display: block; }
  .nx-today-screen .nx-fc-aside { display: none !important; }
  .nx-today-screen .nx-fc-chev.is-open { transform: rotate(90deg); }

  @media (max-width: 1450px) {
    .nx-today-screen .nx-today-grid, .nx-today-screen .nx-today-grid.is-fc { gap: 24px !important; }
    .nx-today-screen .nx-sched { padding: 24px !important; }
    .nx-today-screen .nx-weather { padding: 24px !important; }
    .nx-today-screen .nx-weather-head { grid-template-columns: minmax(0, 1fr) auto !important; grid-template-areas: "title date" "city city" !important; }
    .nx-today-screen .nx-weather-title, .nx-today-screen .nx-today-next .nx-weather-title { font-size: 20px !important; }
    .nx-today-screen .nx-weather-condition { font-size: 23px !important; }
    .nx-today-screen .nx-weather-feels { font-size: 15px !important; }
    .nx-today-screen .nx-today-next .nx-temp > span:first-of-type { font-size: 52px !important; }
  }
  @media (max-width: 1150px) {
    .nx-today-screen .nx-page-title { font-size: 48px !important; }
    .nx-today-screen .nx-page-gap { height: 56px !important; }
    .nx-today-screen .nx-today-grid, .nx-today-screen .nx-today-grid.is-fc {
      grid-template-columns: minmax(0, 1fr) !important;
      grid-template-areas: "calendar" "sched" "notes" "now" "friends" !important;
      grid-template-rows: auto !important;
    }
    .nx-today-screen .nx-sched { min-height: 420px; }
    .nx-today-screen .nx-today-now { min-height: 300px; }
    .nx-today-screen .nx-today-next { min-height: 180px; }
    .nx-today-screen .nx-today-pill { min-height: 60px; }
  }
}
@media ${DESKTOP_MQ} {
  .nx-today-screen .nx-media-grid { grid-template-columns: minmax(0, 1fr) !important; }
  .nx-today-screen .nx-media-art { display: none; }
  .nx-today-screen .nx-today-grid, .nx-today-screen .nx-today-grid.is-fc {
    grid-template-columns: minmax(0, 1.54fr) minmax(300px, 1fr) !important;
    grid-template-areas: "calendar now" "sched now" "sched friends" "notes friends" !important;
    grid-template-rows: auto auto 1fr auto !important; gap: 24px !important;
  }
  .nx-today-screen .nx-page-sub { font-size: 18px !important; margin-bottom: 42px !important; }
  .nx-today-screen .nx-sched { padding: 28px !important; border-radius: 22px !important; }
  .nx-today-screen .nx-sched-head { margin-bottom: 10px !important; }
  .nx-today-screen .nx-sched-tools, .nx-today-screen .nx-sched-add-top { display: none !important; }
  .nx-today-screen .nx-today-now { min-height: 0; }
  .nx-today-screen .nx-today-empty .nx-today-empty-icon { padding: 0 !important; }
  .nx-today-screen .nx-today-quick-note { display: block; padding: 26px; border: 1px solid var(--border-strong); border-radius: 22px; }
  .nx-today-screen .nx-notepad-entry { display: none !important; }
  .nx-today-calendar .nx-day-strip { margin-bottom: 0 !important; }
  @media (max-width: 1100px) {
    .nx-today-screen .nx-today-grid, .nx-today-screen .nx-today-grid.is-fc { grid-template-columns: 1fr !important; grid-template-areas: "calendar" "sched" "notes" "now" "friends" !important; }
  }
}
@media ${PHONE_MQ} {
  .nx-today-screen .nx-today-grid { grid-template-areas: "calendar" "sched" "notes" "now" "next" "month" "friends" !important; }
  .nx-today-calendar { padding: 14px; }
  .nx-today-calendar-head { flex-wrap: wrap; gap: 12px; }
  .nx-today-calendar-head h2 { font-size: 19px; }
  .nx-today-calendar-head button { padding: 6px 10px; font-size: 13px; }
  .nx-sched-quick-add { display: none; }
  .nx-sched-date { font-size: 14px; }
}
`;
