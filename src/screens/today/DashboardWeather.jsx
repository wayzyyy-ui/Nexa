import { signed } from "../../lib/format.js";
import { formatWeatherDate } from "../../lib/weather.js";
import { WeatherAttribution, ForecastList } from "./Weather.jsx";

export function DashboardWeather({ weather, location, onCity, cityPicker, forecastOpen, onForecast }) {
  const now = weather.now, tomorrow = weather.tomorrow;
  return <section className="nx-dashboard-weather">
    <header><h2>Погода</h2><button onClick={onCity}>{location.city || "Выбрать город"}</button></header>
    {cityPicker}
    {now ? <div className="nx-dashboard-weather-main"><strong>{signed(now.temp)}°</strong><div><h3>{now.text}</h3><p>Ощущается как {signed(now.feels)}°</p></div></div>
      : <p role="status">{weather.loading ? "Загружаем погоду…" : "Нет данных"}</p>}
    {(weather.error || weather.offline || weather.stale) && <p role="status">{weather.offline ? "Нет связи — показаны сохранённые данные" : "Не удалось обновить погоду"} <button onClick={weather.refetch}>Повторить</button></p>}
    <div className="nx-dashboard-weather-tomorrow"><div><p>Завтра, {formatWeatherDate(tomorrow?.date || new Date(Date.now() + 86400000))}</p><strong>{tomorrow ? `${signed(tomorrow.temp)}°` : "Нет данных"}</strong></div><p>{tomorrow?.text}{tomorrow?.feels != null && <> · ощущается как {signed(tomorrow.feels)}°</>}</p></div>
    <footer><WeatherAttribution w={weather} /><button onClick={onForecast} aria-expanded={forecastOpen}>Прогноз на 2 недели →</button></footer>
    {forecastOpen && <ForecastList id="nx-dashboard-forecast" days={weather.days} loading={weather.loading} error={weather.error} onRetry={weather.refetch} attribution={weather} />}
  </section>;
}
