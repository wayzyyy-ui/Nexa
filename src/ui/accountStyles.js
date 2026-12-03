import { PHONE_MQ } from "./theme.js";

export const ACCOUNT_CSS = `
.nx-account-shade { position: fixed; inset: 0; z-index: 1100; background: color-mix(in srgb, var(--bg) 75%, transparent); display: grid; place-items: center; padding: 20px; }
.nx-account-menu { width: min(460px, 100%); max-height: calc(100dvh - 40px - var(--sat) - var(--sab)); overflow-y: auto; box-sizing: border-box; padding: 24px; border: 1px solid var(--border); border-radius: 28px; background: var(--panel); color: var(--text); }
.nx-account-menu header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.nx-account-menu h2 { font-size: 24px; margin: 0; color: var(--text); }
.nx-account-menu > button { display: block; width: 100%; margin-top: 12px; padding: 14px 18px; border: 1px solid var(--border); border-radius: 24px; background: var(--panel-2); color: var(--text); text-align: left; font: inherit; overflow-wrap: anywhere; cursor: pointer; }
.nx-account-menu header button { flex-shrink: 0; width: 40px; height: 40px; border: 1px solid var(--border); border-radius: 50%; background: var(--panel-2); color: var(--text); font-size: 24px; cursor: pointer; }
.nx-account-menu small { color: var(--muted); overflow-wrap: anywhere; }
.nx-account-menu button:disabled { opacity: .5; cursor: wait; }
.nx-friends-card > button, .nx-friend-row > button { border: 1px solid var(--border); border-radius: 24px; padding: 10px 14px; background: var(--panel-2); color: var(--text); font: inherit; cursor: pointer; }
@media ${PHONE_MQ} {
  .nx-account-shade { padding: calc(12px + var(--sat)) 12px calc(12px + var(--sab)); }
  .nx-account-menu { padding: 20px; }
}
`;
