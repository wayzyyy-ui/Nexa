// «Сегодня»: на компьютере пять карточек, на телефоне отдельная лента.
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
.nx-dashboard-weather header, .nx-dashboard-weather footer, .nx-dashboard-weather-tomorrow { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
.nx-dashboard-weather button, .nx-today-quick-note header button { border: 0; background: none; font: inherit; font-size: 14px; color: var(--mint); cursor: pointer; padding: 6px 0; }
.nx-dashboard-weather-main { display: flex; gap: 24px; justify-content: space-between; align-items: center; margin: 30px 0; }
.nx-dashboard-weather p { color: var(--muted); }
.nx-dashboard-weather-tomorrow { border-top: 1px solid var(--border-strong); padding-top: 20px; margin-bottom: 16px; }
.nx-today-quick-note header, .nx-today-quick-note h2 { display: flex; align-items: center; gap: 10px; }
.nx-today-quick-note header { justify-content: space-between; margin-bottom: 24px; }
.nx-today-quick-note form { display: flex; align-items: center; gap: 8px; padding: 6px; border: 1px solid var(--border-strong); border-radius: 999px; background: var(--panel); }
.nx-today-quick-note input { flex: 1; width: 0; min-width: 0; border: 0; background: none; color: var(--text); font: inherit; padding: 10px 12px; outline: none; }
.nx-today-quick-note form button { border: 0; border-radius: 999px; padding: 14px 28px; font: inherit; background: color-mix(in srgb, var(--mint) 18%, var(--panel)); color: var(--mint); cursor: pointer; }
.nx-today-quick-note p { color: var(--muted); font-size: 13px; margin-top: 22px; }
.nx-today-notes-icon { display: none; }
.nx-td-local { display: none; }

@media ${DESKTOP_MQ} {
  /* Макет 3848 × 2405 с экспортом в 2×. Выбираем меньший из двух масштабов.
     atan2 и tan дают отношение длин в браузерах без деления px на px. */
  #root:has(.ng-topbar[data-tab="today"]) {
    --today-height: calc(100dvh - var(--tb-h, 0px));
    --today-scale: tan(atan2(min(100vw, var(--today-height) * 1.6), 1924px));
    --today-x: max(0px, (100vw / var(--today-scale) - 1924px) / 2);
    --today-y: max(0px, (var(--today-height) / var(--today-scale) - 1202.5px) / 2);
    border-inline: 0;
  }
  #root .nx-today-screen {
    zoom: var(--today-scale, 1);
    padding: calc(59px + var(--today-y, 0px)) calc(49px + var(--today-x, 0px)) 0 34px !important;
    color: var(--today-text); --muted: var(--today-muted); letter-spacing: normal; --ui-leading: 1.25;
  }
  .nx-today-screen .nx-media-main { zoom: 1; }
  .nx-today-screen .nx-media-grid { grid-template-columns: minmax(0, 1fr) !important; }
  .nx-today-screen :is(.nx-media-art, .nx-notepad-entry, .nx-sched-tools) { display: none !important; }
  #root .nx-today-screen .nx-page-title {
    font-size: 62px !important; --ui-weight: 700; --ui-leading: 1.1;
    height: 70px; padding: 2px 0 0; box-sizing: border-box; letter-spacing: 0;
  }
  .nx-today-screen .nx-page-sub { font-size: 19px !important; height: 26px; margin: 13px 0 47px !important; }
  .nx-today-screen .nx-today-grid, .nx-today-screen .nx-today-grid.is-fc {
    grid-template-columns: minmax(0, 885fr) minmax(0, 575fr) !important;
    grid-template-areas: "calendar now" "sched now" "sched friends" "notes friends" !important;
    grid-template-rows: 204px 141px 263px 225px !important;
    gap: 24px !important; margin: 0; transition: none;
  }
  .nx-today-grid > * { min-width: 0; min-height: 0; height: 100%; }
  #root .nx-today-screen :is(.nx-today-calendar, .nx-sched, .nx-today-quick-note, .nx-dashboard-weather, .nx-friends-card) {
    position: relative; box-sizing: border-box; height: 100%; min-width: 0; padding: 24px 31px 20px !important;
    border-radius: 22px !important; border: 1px solid var(--surface-line) !important;
    background: rgb(var(--glass-rgb) / calc(0.2 * var(--glass-k))) !important; box-shadow: none !important;
  }
  #root .nx-today-screen :is(.nx-sched, .nx-dashboard-weather, .nx-friends-card) {
    overflow: auto; overscroll-behavior: contain; scrollbar-width: thin;
  }
  #root .nx-today-screen :is(h2, h3, .nx-sched-name) {
    font-size: 25px; --ui-weight: 700; color: var(--today-text); margin: 0; letter-spacing: 0;
  }
  #root .nx-today-screen :is(.nx-sched-all, header button, footer button) {
    padding: 0; border: none; background: none; color: var(--mint); font: inherit; font-size: 16px;
    cursor: pointer; white-space: nowrap;
  }
  #root .nx-today-screen :is(.nx-sched-all, header button, footer button):hover { text-decoration: underline; }
  .nx-today-screen :is(.nx-friends-search, .nx-today-quick-note form, .nx-sched-quick-add) {
    background: var(--today-input); border-color: var(--today-line); white-space: nowrap; box-sizing: border-box;
  }
  .nx-today-screen input::placeholder { opacity: 1; color: var(--muted); }
  .nx-today-screen :is(.nx-friends-search, .nx-today-quick-note form):focus-within { border-color: var(--mint); }
  #root .nx-today-screen :is(.nx-sched-quick-add strong, .nx-friends-invite) {
    --ui-weight: 700; font-size: 20px; background: var(--action-mint) !important; color: var(--on-accent) !important;
    border: 0; box-shadow: none !important; text-align: center;
  }

  /* Календарь */
  #root .nx-today-screen .nx-today-calendar { padding-top: 20px !important; }
  #root .nx-today-screen .nx-today-calendar-head h2 { font-size: 24px; margin-bottom: 5px; }
  #root .nx-today-calendar-head button {
    display: grid; place-items: center; width: 50px; height: 46px; padding: 0; font-size: 17px;
    --ui-weight: 650; color: var(--today-text); border: 1px solid var(--today-line);
    border-radius: 14px !important; background: color-mix(in srgb, var(--today-input) 24%, transparent);
  }
  #root .nx-today-calendar-head button:first-child svg { transform: rotate(180deg); }
  #root .nx-today-calendar-head button:last-child { width: 116px; }
  .nx-today-calendar-head button svg { stroke-width: 3.4; }
  .nx-today-calendar-head button svg path { stroke-linecap: butt; }
  #root .nx-today-calendar-head button:hover { border-color: var(--mint); }
  #root .nx-today-calendar .nx-day-strip {
    display: grid !important; grid-template-columns: repeat(7, minmax(0, 1fr)); overflow: visible !important; margin: 0 !important; padding: 0 !important;
  }
  #root .nx-today-calendar .nx-day-chip {
    position: relative; display: flex; flex-direction: column; align-items: center;
    box-sizing: border-box; min-width: 0 !important; height: 89px; padding: 10px 0 0 !important;
    border-radius: 14px !important; --ui-leading: 1;
  }
  #root .nx-day-chip[aria-selected="false"] {
    border-color: var(--today-line) !important; background: rgb(var(--glass-rgb) / 0.18) !important; color: var(--today-text) !important;
  }
  #root .nx-day-chip[aria-selected="false"]:hover { border-color: var(--mint) !important; }
  #root .nx-day-chip span:first-child { font-size: 16px !important; --ui-leading: 1.25; opacity: 1 !important; color: var(--muted); }
  #root .nx-day-chip .nx-day-num { font-size: 32px !important; margin-top: 6px !important; --ui-weight: 600; }
  #root .nx-day-chip[aria-selected="true"] span { --ui-weight: 800; color: var(--on-accent); }
  #root .nx-day-chip[aria-selected="true"] .nx-day-num { font-size: 51px !important; margin-top: 0 !important; --ui-weight: 800; }
  .nx-day-dot { position: absolute; bottom: 2px; }
  .nx-day-chip[aria-selected="true"] .nx-day-num { transform: scaleX(1.05); }
  .nx-today-calendar:has(.nx-month) { z-index: 4; }
  .nx-today-calendar .nx-month {
    position: absolute; top: 72px; right: 31px; width: 420px; background: var(--today-input);
  }

  /* Расписание */
  #root .nx-today-screen .nx-sched { padding-top: 27px !important; }
  #root .nx-sched .nx-sched-head { height: 36px; gap: 36px !important; margin-bottom: 10px !important; }
  #root .nx-sched .nx-sched-name { font-size: 27px; }
  .nx-sched-count { position: relative; top: 2px; font-size: 16px; background: var(--today-input); padding: 6px 17px; }
  .nx-sched-all { letter-spacing: 0.2px; margin: 7px 0 0 auto; }
  .nx-sched-date { font-size: 18px; text-transform: none; margin: 0 0 23px; height: 24px; }
  .nx-sched-date::first-letter, .nx-sched-overview strong::first-letter { text-transform: uppercase; }
  .nx-sched-quick-add { height: 65px; padding: 0 8px 0 19px; font-size: 19px; }
  .nx-sched-quick-add strong { display: grid; place-items: center; width: 186px; height: 50px; padding: 0; }
  .nx-sched-until { margin-top: 18px; }
  .nx-today-empty-icon { width: 95px; height: 85px; background: var(--today-icon); }
  .nx-today-empty-icon svg { width: 58px; height: 58px; stroke-width: 1.95; }
  .nx-today-empty .nx-pop { padding: 18px 0 0 !important; gap: 9px !important; }
  #root .nx-today-empty .nx-pop > div:first-child { font-size: 25px !important; --ui-weight: 700; }
  .nx-today-empty .nx-pop > div:nth-child(2) { font-size: 18px !important; max-width: 100% !important; }
  .nx-sched-overview button {
    display: grid; gap: 6px; width: 100%; padding: 14px 0; background: none; color: inherit;
    border: 0; border-top: 1px solid var(--today-line); font: inherit; text-align: left; cursor: pointer; overflow-wrap: anywhere;
  }
  .nx-sched-overview strong { color: var(--mint); --ui-weight: 700; }
  .nx-sched-overview button:hover { background: var(--hover); }

  /* Заметки */
  #root .nx-today-screen .nx-today-quick-note { display: block; padding-top: 23px !important; }
  .nx-today-quick-note header h2 { gap: 9px; margin-left: -1px !important; }
  .nx-today-quick-note header { height: 32px; margin-bottom: 25px; }
  .nx-today-quick-note form { height: 73px; padding: 0 10px 0 19px; }
  .nx-today-quick-note input { padding: 0 0 2px; font-size: 19px; }
  .nx-today-quick-note form button {
    height: 55px; width: 170px; padding: 0; --ui-weight: 700; font-size: 18px; background: var(--today-icon);
  }
  .nx-today-quick-note p { font-size: 16px; margin: 24px 0 0; }

  /* Погода */
  .nx-dashboard-weather header { height: 33px; }
  #root .nx-today-screen .nx-dashboard-weather header button {
    font-size: 17px; margin-bottom: 5px; color: var(--muted); max-width: 65%; text-overflow: ellipsis; overflow: hidden;
  }
  .nx-dashboard-weather-main { margin: 24px 0; height: 91px; }
  .nx-dashboard-weather-main > strong { position: relative; bottom: 4px; margin-left: 3px; font-size: 82px; letter-spacing: 1px; --ui-weight: 600; --ui-leading: 1; white-space: nowrap; }
  .nx-dashboard-weather-main > div { min-width: 0; max-width: 54%; }
  #root .nx-today-screen .nx-dashboard-weather-main h3 {
    font-size: 35px; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; margin: 0 0 13px;
  }
  .nx-dashboard-weather-main p { font-size: 23px; letter-spacing: 0.18px; white-space: nowrap; }
  .nx-dashboard-weather > [role="status"] { margin: 18px 0; }
  .nx-dashboard-weather-tomorrow {
    align-items: baseline; border-color: var(--today-line); padding-top: 21px; margin-bottom: 4px; gap: 8px;
  }
  .nx-dashboard-weather-tomorrow > div { font-size: 22px; letter-spacing: 0.16px; white-space: nowrap; }
  .nx-dashboard-weather-tomorrow strong { display: block; font-size: 48px; padding-left: 2px; --ui-weight: 600; letter-spacing: 1px; margin-top: 13px; }
  .nx-dashboard-weather-tomorrow strong.nx-no-temperature { font-size: 22px; }
  .nx-dashboard-weather-tomorrow > p { font-size: 15px; text-align: right; max-width: 49%; overflow-wrap: anywhere; }
  .nx-dashboard-weather footer { flex-wrap: nowrap; justify-content: flex-end; }
  .nx-dashboard-weather .nx-weather-attr { margin: 4px auto 0 0; font-size: 14px !important; text-decoration: none !important; }
  .nx-dashboard-weather .nx-city-picker, .nx-dashboard-weather .nx-fc-slide {
    position: absolute; inset: 0; z-index: 1; margin: 0 !important; background: var(--today-input) !important;
    overflow: auto; border: none !important;
  }
  .nx-dashboard-weather .nx-city-picker { padding: 24px; }
  #root .nx-today-screen .nx-dashboard-weather:has(.nx-fc-slide, .nx-city-picker) { overflow: hidden !important; }

  /* Друзья */
  #root .nx-today-screen .nx-friends-card { padding-top: 26px !important; }
  #root .nx-today-screen .nx-friends-card h2 { font-size: 27px; }
  .nx-today-screen .nx-friends-card header { height: 36px; }
  .nx-today-screen .nx-friends-search { height: 58px; padding: 5px 7px 5px 17px; margin: 20px 0 38px; }
  .nx-today-screen .nx-friends-search input { font-size: 17px; padding: 0 0 2px; }
  .nx-today-screen .nx-friends-search button { border-color: var(--today-line); font-size: 20px; width: 112px; padding: 0; --ui-weight: 650; }
  .nx-today-screen .nx-friends-empty { padding: 0; }
  .nx-today-screen .nx-friends-empty > div { height: 99px; width: 112px; border-radius: 24px; background: var(--today-icon); margin-bottom: 19px; }
  .nx-today-screen .nx-friends-empty svg { width: 54px; height: 54px; stroke-width: 1.25; }
  #root .nx-today-screen .nx-friends-empty h3 { font-size: 26px; margin-bottom: 10px; }
  .nx-today-screen .nx-friends-empty p { font-size: 19px; --ui-leading: 1.4; }
  #root .nx-today-screen .nx-friends-invite { display: block; width: 79%; margin: 15px auto 0 11.4%; height: 58px; padding: 0; }


  /* Общие панели получают эти размеры только на «Сегодня». */
  #root:has(.ng-topbar[data-tab="today"]) .ng-sidebar.nx-side {
    zoom: var(--today-scale);
    margin: calc(14px + var(--today-y)) 0 0 calc(27px + var(--today-x));
    top: auto !important; height: 1172px !important; width: 330px; min-width: 330px;
    background: var(--today-side) !important; padding: 21px 12px 26px; border: 0;
    box-shadow: inset 0 0 0 1px var(--border) !important; gap: 0;
  }
  #root:has(.ng-topbar[data-tab="today"]) .ng-sidebar.nx-side.is-min { width: 72px; min-width: 72px; }
  #root:has(.ng-topbar[data-tab="today"]) .nx-side:not(.is-min) {
    & .nx-side-top { height: 38px; padding: 0 13px 0 18px; margin-bottom: 16px; }
    & .nx-side-brand { gap: 22px; }
    & .nx-side-brand svg:first-child { width: 32px; height: 31px; }
    & .nx-side-brand svg:last-child { width: 108px; height: 18px; }
    & .nx-side-toggle svg { width: 21px; height: 21px; }
    & .nx-side-sec { font-size: 15px; padding: 0 19px; margin: 0 0 4px; }
    & .nx-side-item { justify-content: flex-start; height: 61px; flex-shrink: 0; font-size: 17.5px; gap: 12px; padding-left: 13px; --ui-weight: 570; }
    & > .nx-side-item > svg { width: 31px; height: 31px; stroke-width: 1.8; }
    & > .nx-side-item[aria-current] > svg { stroke-width: 3.5; }
    & > .nx-side-item:first-of-type > svg { transform: scale(1.13); }
    & > .nx-side-item[aria-label="Медиа"] { --ui-weight: 800; margin-top: -3px; }
    & > .nx-side-item[aria-label="Ассистент"] { margin-top: 6px; }
    & .nx-side-item[aria-current] { background: linear-gradient(90deg, color-mix(in srgb, var(--mint) 12%, transparent), color-mix(in srgb, var(--mint) 18%, transparent) 45%, transparent); border-radius: 999px 0 0 999px; }
    & .nx-side-thumb, & .nx-side-line { display: none; }
    & .nx-side-devs { margin-top: 35px; }
    & .nx-side-devs-head { padding-right: 16px; margin-bottom: 10px; }
    & .nx-side-add { width: 28px; height: 28px; border-radius: 10px; }
    & .nx-side-add svg { width: 20px; height: 20px; }
    & .nx-side-dev { padding: 8px 8px 8px 31px; gap: 14px; }
    & .nx-side-dot { width: 10px; height: 10px; }
    & .nx-side-dot[aria-label="В сети"] { box-shadow: 0 0 7px var(--mint); }
    & .nx-side-dev-name { font-size: 17.5px; }
    & .nx-side-dev-sub { font-size: 15px; }
    & .nx-side-ver { font-size: 14.5px; padding: 16px 19px 0; }
    & .nx-side-line ~ .nx-side-item { height: 44px; padding-left: 21px; --ui-weight: 500; gap: 7px; }
    & .nx-side-line ~ .nx-side-item > svg, & .nx-side-about-ico { width: 26px; }

  }
  #root:has(.ng-topbar[data-tab="today"]) .nx-side-item[aria-label="Аккаунты · выход"] { display: none; }
  #root .ng-topbar[data-tab="today"] {
    zoom: var(--today-scale); gap: 20px !important; left: auto; height: auto;
    padding: calc(70px + var(--today-y)) calc(49px + var(--today-x)) 0 0 !important;
    & .nx-top-search, & .nx-top-group {
      box-sizing: border-box; display: flex !important; height: 60px; border: none !important;
      background: var(--today-bar) !important; box-shadow: inset 0 0 0 1px var(--border) !important;
    }
    & .nx-top-search { width: 227px; padding: 0 25px !important; font-size: 21px !important; gap: 6px; color: var(--muted) !important; --ui-weight: 700; }
    & .nx-top-search svg { width: 20px; height: 20px; }
    & .nx-top-search svg * { stroke: var(--muted); stroke-width: 3; }
    & .nx-top-group { width: 393px; gap: 0; padding: 0 1px 0 21px; }
    & .nx-td-date-long, & .nx-top-search-icon { display: none !important; }
    & .ng-timedate { gap: 4px; letter-spacing: normal; flex: 1; margin: 0; --ui-weight: 700; }
    & .nx-td-time { font-size: 21px !important; }
    & .nx-td-time::after { content: " ·"; }
    & .nx-td-local { display: block; font-size: 16px; color: var(--muted); }
    & :is(.nx-tb-bell, .nx-tb-quick) { background: transparent !important; width: 38px !important; height: 38px !important; }
    & :is(.nx-tb-bell, .nx-tb-quick) svg { width: 25px !important; height: 25px !important; }
    & .nx-tb-user { width: 58px !important; height: 58px !important; margin-left: 14px; }
    & .nx-tb-user svg { width: 42px !important; height: 42px !important; }
    & .nx-tb-user svg circle { transform: translateY(-2px); }
    & .nx-tb-user svg path { d: path("M5 20c0-9 14-9 14 0"); }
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
