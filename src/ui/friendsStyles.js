import { PHONE_MQ } from "./theme.js";
export const FRIENDS_CSS = `
.nx-friends-screen { padding: 44px 32px; text-align: left; }
.nx-friends-screen > .nx-friends-card { margin-bottom: 20px; }
.nx-friends-card { padding: 26px; border: 1px solid var(--border-strong); border-radius: 22px; background: color-mix(in srgb, var(--panel-2) 28%, transparent); min-width: 0; }
.nx-friends-card header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.nx-friends-card h2 { font-size: 25px; color: var(--text); margin: 0 0 18px; }
.nx-friends-card header h2 { margin: 0; }
.nx-friends-card button, .nx-friends-id button, .nx-friends-status button { font: inherit; cursor: pointer; }
.nx-friends-card header button { background: none; border: 0; color: var(--mint); font-size: 14px; }
.nx-friends-search { display: flex; padding: 5px; gap: 8px; border: 1px solid var(--border-strong); border-radius: 999px; background: var(--search-surface); margin: 24px 0; }
.nx-friends-search input { font: inherit; font-size: 15px; flex: 1; width: 0; min-width: 0; background: none; border: 0; color: var(--text); padding: 8px 12px; outline: none; }
.nx-friends-search button, .nx-friend-row button, .nx-friends-id button, .nx-friends-status button { border: 1px solid var(--border-strong); border-radius: 999px; background: transparent; padding: 8px 18px; color: var(--text); }
.nx-friends-empty { text-align: center; padding: 12px 0 24px; }
.nx-friends-empty > div { display: grid; place-items: center; width: 92px; height: 84px; background: color-mix(in srgb, var(--mint) 14%, transparent); border-radius: 22px; margin: 0 auto 24px; }
.nx-friends-empty h3 { font-size: 24px; margin: 0 0 12px; }
.nx-friends-card p { color: var(--muted); line-height: 1.5; }
.nx-friends-invite { width: 100%; padding: 14px; border-radius: 999px; border: 0; background: var(--action-mint); color: var(--on-accent); font-weight: 600 !important; }
.nx-friends-incoming { display: block; padding: 10px 0; color: var(--mint); border: 0; background: none; }
.nx-friends-preview { display: grid; gap: 12px; padding: 16px 0; }
.nx-friends-preview button { display: flex; align-items: center; gap: 12px; background: none; color: var(--text); border: 0; padding: 8px; text-align: left; }
.nx-friends-id { display: flex; align-items: center; gap: 8px; margin-bottom: 24px; }
.nx-friends-id strong { user-select: all; white-space: nowrap; }
.nx-friends-id button { display: grid; place-items: center; flex: 0 0 40px; height: 40px; padding: 0; }
.nx-friends-status { color: var(--muted); padding: 12px 0; }
.nx-friend-row { display: flex; justify-content: space-between; gap: 16px; padding: 18px 0; border-top: 1px solid var(--border); align-items: center; }
.nx-friend-row > div { display: flex; align-items: center; gap: 12px; }
.nx-friend-row small { display: block; color: var(--muted); margin-top: 4px; }
.nx-friend-actions { flex-wrap: wrap; }
.nx-friend-row > span { min-width: 0; overflow-wrap: anywhere; }
.nx-side-friends .nx-side-devs-list { max-height: 160px; overflow-y: auto; }
@media ${PHONE_MQ} {
  .nx-friends-screen .nx-page-sub { display: none; }
  .nx-friends-screen > .nx-page-title { margin-bottom: 28px; }
  .nx-friends-card { padding: 20px 16px; }
  .nx-friends-card h2 { font-size: 21px; }
  .nx-friend-row { flex-wrap: wrap; }
  .nx-friends-search input { font-size: 16px; }
}
`;
