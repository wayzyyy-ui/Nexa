import { useState } from "react";
import { C } from "./theme.js";
import { Icon } from "./icons.jsx";
import { QrCode } from "./base.jsx";
import { pairUrl } from "../lib/pairing.js";
import { mmss } from "../lib/format.js";

// Экран компьютера использует ту же живую сессию подключения, что и шторка телефона.
export function PairConnection({ session, online, expired, locked, left, onNewCode, onClose, enterForm, onBt }) {
  const [enter, setEnter] = useState(false);
  const [qr, setQr] = useState(false);
  const inactive = !online || expired || locked;
  return (
    <section className="nx-connection nx-scroll" role="dialog" aria-labelledby="nx-connection-title" data-no-swipe>
      <h1 id="nx-connection-title">Подключение</h1>
      <button className="nx-connection-back" onClick={onClose}>← Назад</button>
      <h2>Добавить устройство</h2>
      <p className="nx-connection-sub">Файлы, заметки и дела — рядом на любом вашем устройстве.</p>
      <div className="nx-connection-grid">
        <div className="nx-connection-code">
          <div className="nx-connection-label">ПОДКЛЮЧЕНИЕ ПО КОДУ</div>
          <h3>{enter ? "Введите код другого устройства" : "Свяжите устройство с NEXA"}</h3>
          <p>Войдите в NEXA на другом устройстве и подтвердите подключение.</p>
          {enter ? enterForm : <>
            {qr && !inactive ? <div className="nx-connection-qr"><QrCode text={pairUrl(session.code)} size={200} label="QR-код для подключения устройства" /></div>
              : <div className="nx-connection-digits" aria-label="Код подключения" style={{ opacity: inactive ? 0.4 : 1 }}>
                {(session?.code || "——————").split("").map((ch, i) => <span key={i}>{ch}</span>)}
              </div>}
            <p className="nx-connection-time" role="status">{!online ? "Нет связи — проверьте интернет" : locked ? "Слишком много попыток. Обновите код" : expired ? "Код истёк — обновите его" : `Код действителен ещё ${mmss(left)}`}</p>
            <div className="nx-connection-actions">
              <button className="nx-primary" disabled={!online} onClick={onNewCode}>Обновить код</button>
              <button className="nx-icon-btn" disabled={inactive} onClick={() => setQr(!qr)} aria-label={qr ? "Показать код" : "Показать QR-код"} aria-pressed={qr}>{Icon.qr({ c: C.text, s: 26 })}</button>
            </div>
          </>}
          <div className="nx-connection-wait">{enter ? "Код находится на экране другого устройства" : inactive ? "Подключение станет доступно с действующим кодом" : "Ожидаем подключения устройства"}</div>
          <button className="nx-connection-link" onClick={() => setEnter(!enter)}>{enter ? "Показать мой код" : "У меня есть код"}</button>
        </div>
        <aside className="nx-connection-help">
          <h3>Как подключиться</h3>
          <ol>{[
            ["Откройте NEXA", "Запустите приложение или сайт на другом устройстве и войдите в свой аккаунт."],
            ["Добавьте устройство", "В разделе «Устройства» нажмите «Добавить устройство»."],
            ["Введите код", "Выберите «У меня есть код» и введите 6 символов с этого экрана."],
          ].map(([title, text]) => <li key={title}><strong>{title}</strong><p>{text}</p></li>)}</ol>
          <a className="nx-connection-link" href="https://nexa-link.ru" target="_blank" rel="noreferrer">Открыть сайт NEXA →</a>
          {onBt && <button className="nx-connection-link" onClick={onBt}>По Bluetooth — часы, наушники →</button>}
        </aside>
      </div>
      <strong className="nx-connection-security">Подключайте только свои устройства</strong>
      <p className="nx-connection-sub">Не сообщайте код другим людям. После подключения устройство появится в списке слева.</p>
    </section>
  );
}
