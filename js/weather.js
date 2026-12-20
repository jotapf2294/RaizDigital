export const WEATHER_SETTINGS_ID = 'weather-settings';
export const WEATHER_FORECAST_ID = 'weather-forecast';

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function weatherAdvice(day) {
  if (!day || !isFiniteNumber(day.precipitationMm) || !isFiniteNumber(day.maxTemperatureC)) {
    return {
      kind: 'neutral',
      title: 'Previsão incompleta',
      message: 'Confirma as condições no local e verifica a humidade do solo antes de alterar regas.'
    };
  }
  if (day.precipitationMm >= 5 || (day.precipitationMm >= 2 && day.precipitationProbability >= 70)) {
    return {
      kind: 'rain',
      title: 'Chuva prevista — reavalia as regas',
      message: 'Podes adiar as regas previstas para hoje, mas confirma a chuva efetiva e a humidade do solo.'
    };
  }
  if (day.maxTemperatureC >= 32 && day.precipitationMm < 2) {
    return {
      kind: 'heat',
      title: 'Calor forte previsto',
      message: 'Verifica a humidade do solo e considera regar cedo. A previsão não substitui as necessidades da cultura.'
    };
  }
  if (day.maxTemperatureC >= 28) {
    return {
      kind: 'warm',
      title: 'Dia quente previsto',
      message: 'Acompanha a humidade do solo; evita aumentar a rega apenas com base na temperatura.'
    };
  }
  return {
    kind: 'neutral',
    title: 'Sem alerta meteorológico significativo',
    message: 'Mantém o plano e confirma as condições reais do solo e das plantas.'
  };
}

function parseDailyForecast(daily) {
  const { time, temperature_2m_max: temperatures, precipitation_sum: precipitation, precipitation_probability_max: probabilities } = daily || {};
  if (!Array.isArray(time) || !Array.isArray(temperatures) || !Array.isArray(precipitation) || !Array.isArray(probabilities)
    || !time.length || temperatures.length !== time.length || precipitation.length !== time.length || probabilities.length !== time.length) {
    throw new Error('A resposta meteorológica não contém uma previsão diária completa.');
  }
  return time.map((date, index) => {
    const maxTemperatureC = Number(temperatures[index]);
    const precipitationMm = Number(precipitation[index]);
    const precipitationProbability = Number(probabilities[index]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(maxTemperatureC)
      || !Number.isFinite(precipitationMm) || !Number.isFinite(precipitationProbability)) {
      throw new Error('A resposta meteorológica contém valores inválidos.');
    }
    return { date, maxTemperatureC, precipitationMm, precipitationProbability };
  });
}

export async function fetchLocalForecast(location, fetcher = fetch) {
  if (!location || !isFiniteNumber(location.latitude) || !isFiniteNumber(location.longitude)
    || location.latitude < -90 || location.latitude > 90 || location.longitude < -180 || location.longitude > 180) {
    throw new Error('A localização meteorológica guardada é inválida.');
  }
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    daily: 'temperature_2m_max,precipitation_sum,precipitation_probability_max',
    forecast_days: '5',
    timezone: 'auto'
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetcher(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`O serviço meteorológico respondeu com o estado ${response.status}.`);
    const data = await response.json();
    return { fetchedAt: Date.now(), daily: parseDailyForecast(data.daily) };
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('A atualização da previsão demorou demasiado. Tenta novamente.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
