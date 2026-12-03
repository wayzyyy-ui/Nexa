import { PHONE_MQ, DESKTOP_MQ } from "./theme.js";

export const PAIRING_CSS = `
@media ${PHONE_MQ} {
  .nx-pair-sheet { height: min(740px, calc(100dvh - var(--sat) - 12px)); display: flex; flex-direction: column; }
  .nx-pair-sheet > * { flex-shrink: 0; }
  .nx-pair-mode { flex: 1 0 auto; }
}
@media ${DESKTOP_MQ} {
  .nx-connection { position: fixed; inset: var(--tb-h, 0px) 0 0 var(--nav-w); z-index: 45;
    overflow-y: auto; box-sizing: border-box; padding: 44px 40px; text-align: left;
    background: linear-gradient(to bottom right, var(--home-bg-a), var(--home-bg-mid) 50%, var(--home-bg-b));
    color: var(--text); }
  .nx-connection h1 { margin: 0 0 48px; line-height: 1.1; font-family: inherit; font-size: clamp(38px, 3.2vw, 64px); font-weight: 700; }
  .nx-connection h2 { margin: 18px 0 8px; font-size: clamp(26px, 2.2vw, 40px); color: var(--text); }
  .nx-connection h3 { margin: 18px 0; font-size: clamp(22px, 1.7vw, 32px); line-height: 1.25; }
  .nx-connection p { color: var(--muted); line-height: 1.5; }
  .nx-connection button { font: inherit; cursor: pointer; }
  .nx-connection-back, .nx-connection-link { border: 0; background: none; padding: 0; text-align: left; color: var(--mint); }
  .nx-connection-back { color: var(--muted); }
  .nx-connection-sub { font-size: 17px; max-width: 760px; }
  .nx-connection-grid { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(270px, 1fr); gap: 28px; margin: 32px 0; }
  .nx-connection-code, .nx-connection-help { border: 1px solid var(--border-strong); border-radius: 28px; padding: clamp(24px, 2.4vw, 44px); }
  .nx-connection-code { background: color-mix(in srgb, var(--bg) 62%, transparent); }
  .nx-connection-help { background: color-mix(in srgb, var(--panel-2) 28%, transparent); }
  .nx-connection-label { color: var(--mint); font-size: 13px; }
  .nx-connection-digits { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin: 38px 0 22px; user-select: all; }
  .nx-connection-digits span { display: grid; place-items: center; height: clamp(62px, 6vw, 112px); border: 1px solid var(--border-strong); border-radius: 16px; font-size: clamp(30px, 3vw, 58px); }
  .nx-connection-qr { display: flex; justify-content: center; margin: 24px 0; }
  .nx-connection-time { text-align: center; font-size: 15px; }
  .nx-connection-actions { display: flex; justify-content: center; gap: 16px; margin: 30px 0; }
  .nx-connection-actions .nx-primary { padding: 15px 32px; min-width: 55%; border: 0; border-radius: 999px; background: var(--action-mint); color: var(--on-accent); font-weight: 600; }
  .nx-connection-actions .nx-icon-btn { width: 60px; height: 54px; display: grid; place-items: center; border: 1px solid var(--border-strong); border-radius: 999px; background: var(--panel-2); }
  .nx-connection-wait { border-top: 1px solid var(--border-strong); padding: 22px 0; text-align: center; }
  .nx-connection-help h3 { margin-top: 0; }
  .nx-connection-help ol { list-style: none; counter-reset: steps; padding: 0; margin: 30px 0; display: grid; gap: 28px; }
  .nx-connection-help li { counter-increment: steps; position: relative; padding-left: 48px; }
  .nx-connection-help li::before { content: counter(steps); position: absolute; left: 0; top: 0; width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--border-strong); border-radius: 999px; color: var(--mint); }
  .nx-connection-help li p { margin-top: 8px; font-size: 15px; }
  .nx-connection-help .nx-connection-link { display: block; margin-top: 20px; font-size: 15px; }
  .nx-connection-security { display: block; margin-bottom: 8px; font-size: 18px; }
  @media (max-width: 1100px) { .nx-connection { padding: 32px 24px; } .nx-connection-grid { grid-template-columns: 1fr; } }
}
`;
