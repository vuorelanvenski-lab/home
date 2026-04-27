import React, { useEffect, useRef, useState } from 'react';
import vkyLogo from '../kh.svg';

const proxyOptions = [
  'https://corsproxy.io/?',
  'https://api.allorigins.win/raw?url='
];
const TIMEOUT_MS = 8000;
const MAX_RETRIES = 2;

const fetchWithTimeout = async (url: string, timeoutMs: number = TIMEOUT_MS): Promise<Response> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
};

const fetchWithFallback = async (url: string, retryCount = 0): Promise<Response> => {
  try {
    const direct = await fetchWithTimeout(url);
    if (direct.ok) return direct;
  } catch (err) {}

  for (const proxy of proxyOptions) {
    try {
      const proxied = await fetchWithTimeout(`${proxy}${encodeURIComponent(url)}`);
      if (proxied.ok) return proxied;
    } catch { continue; }
  }

  if (retryCount < MAX_RETRIES) {
    const backoffMs = Math.min(1000 * Math.pow(2, retryCount), 5000);
    await new Promise(resolve => setTimeout(resolve, backoffMs));
    return fetchWithFallback(url, retryCount + 1);
  }

  throw new Error(`Failed to fetch`);
};

function Hero() {
  const heroRef = useRef<HTMLElement>(null);
  const [todayFood, setTodayFood] = useState<string>('Loading...');
  const [staffFood, setStaffFood] = useState<string>('Loading...');
  const [customTicker, setCustomTicker] = useState<string>(localStorage.getItem('customTickerText') || '');
  const [nextMeal, setNextMeal] = useState<{ name: string, time: string }>({ name: 'Ladataan...', time: '--:--:--' });
  const [weather, setWeather] = useState<{ temp: string, high: string, low: string, wind: string, precip: string } | null>(null);

  useEffect(() => {
    const fetchWeather = async () => {
      try {
        const response = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=64.2222&longitude=27.7286&current_weather=true&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Europe%2FHelsinki'
        );

        if (!response.ok) return;

        const data = await response.json();
        const currentTemp = Math.round(data?.current_weather?.temperature);
        const wind = Math.round(data?.current_weather?.windspeed);
        const high = Math.round(data?.daily?.temperature_2m_max?.[0]);
        const low = Math.round(data?.daily?.temperature_2m_min?.[0]);
        const precip = data?.daily?.precipitation_sum?.[0] || 0;

        setWeather({
          temp: `${currentTemp}°C`,
          high: `${high}°C`,
          low: `${low}°C`,
          wind: `${wind} m/s`,
          precip: `${precip} mm`
        });
      } catch (err) {
        console.error('Failed to fetch weather', err);
      }
    };

    fetchWeather();
    const interval = setInterval(fetchWeather, 30 * 60000); // 30 minuuttia
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const updateMealCountdown = () => {
      const now = new Date();
      const lunch = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 0, 0);
      const dinner = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 16, 0, 0);

      let target: Date;
      let mealName: string;

      if (now.getTime() < lunch.getTime()) {
        target = lunch;
        mealName = 'Lounas';
      } else if (now.getTime() < dinner.getTime()) {
        target = dinner;
        mealName = 'Päivällinen';
      } else {
        // Päivällisen jälkeen näytetään tekstiä keskiyöhön asti
        setNextMeal({ name: 'Kaikki ruokailtu', time: '' });
        return;
      }

      const diffMs = target.getTime() - now.getTime();
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

      const formattedTime = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

      setNextMeal({ name: mealName, time: formattedTime });
    };

    updateMealCountdown();
    const interval = setInterval(updateMealCountdown, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const restaurantId = 'c9266fa6-dd31-4800-92b2-1a41b6267613';
    const base = 'https://menu.leijonacatering.fi/AromieMenus/FI/Default/Leijona/HoikanhoviKajaani';
    const today = new Date().toISOString().slice(0, 10);

    const decodeHtml = (value: string) => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(value, 'text/html');
      return (doc.documentElement.textContent || '').trim();
    };

    const fetchTodayFood = async () => {
      try {
        const dinerGroupsUrl = `${base}/api/GetRestaurantPublicDinerGroups?id=${restaurantId}&startDate=${today}&endDate=${today}`;
        
        let dinerGroupResponse;
        try {
          dinerGroupResponse = await fetchWithFallback(dinerGroupsUrl);
        } catch (err) {
          setTodayFood('Menu service unavailable');
          return;
        }

        const dinerGroups = await dinerGroupResponse.json();

        // Apufunktio yhden ruokalistan hakemiseen
        const fetchMenuForGroup = async (feedId: string) => {
          const rssUrl = `${base}/api/Common/Restaurant/GetRssFeed/${feedId}/0`;
          const rssResponse = await fetchWithFallback(rssUrl);
          const xmlText = await rssResponse.text();
          const xmlDoc = new DOMParser().parseFromString(xmlText, 'text/xml');
          
          const descriptionNode = xmlDoc.querySelector('channel > item > description');
          const descriptionRaw = descriptionNode?.textContent?.trim() || '';

          if (!descriptionRaw) return '';

          // Palautetaan alkuperäinen toimiva parsintalogiikka
          // Otetaan raakadatasta &lt;br&gt; ja muutetaan ne <br> jotta split('<br>') toimii
          let plain = descriptionRaw.replace(/&lt;br\s*\/?[&gt;>]/gi, '<br>');
          plain = decodeHtml(plain);
          if (!plain.includes('<br>')) {
            plain = descriptionRaw.replace(/&lt;br\s*\/?[&gt;>]/gi, '<br>');
          }
          
          const sections = ['Aamupala', 'Lounas', 'Lounas 2', 'Päivällinen', 'Iltapala'];
          let formatted = '';
          
          sections.forEach((section) => {
            const sectionRegex = new RegExp(`${section}:\\s*([^]*?)(?=(?:Aamupala:|Lounas:|Lounas 2:|Päivällinen:|Iltapala:|$))`, 'i');
            const match = plain.match(sectionRegex);
            
            if (match && match[1]?.trim()) {
              const items = match[1]
                .split('<br>')
                .map(item => item.trim())
                .filter(item => item && item.length > 0);
              
              if (items.length > 0) {
                let displayTitle = section.charAt(0).toUpperCase() + section.slice(1);
                
                if (section.toLowerCase() === 'lounas 2') {
                  displayTitle = 'Päivällinen';
                }
                
                formatted += `${displayTitle}:\n`;
                items.forEach(item => {
                  formatted += `• ${item}\n`;
                });
                formatted += '\n';
              }
            }
          });
          
          return formatted.trim() || plain.replace(/<br>/g, '\n');
        };

        // Haetaan Varusmiehet (yleensä listan ensimmäinen, indeksi 0)
        if (Array.isArray(dinerGroups) && dinerGroups.length > 0 && dinerGroups[0]?.Id) {
          const menu = await fetchMenuForGroup(dinerGroups[0].Id);
          setTodayFood(menu || 'Ei varusmiesten ruokalistaa');
        } else {
          setTodayFood('Ei varusmiesten ruokalistaa');
        }

        // Haetaan Henkilöstö (yleensä listan toinen, indeksi 1)
        if (Array.isArray(dinerGroups) && dinerGroups.length > 2 && dinerGroups[2]?.Id) {
          const staffMenu = await fetchMenuForGroup(dinerGroups[2].Id);
          setStaffFood(staffMenu || 'Ei henkilöstöruokailua');
        } else {
          setStaffFood('Ei henkilöstöruokailua');
        }
      } catch (err) {
        setTodayFood('Menu load failed');
        setStaffFood('Menu load failed');
      }
    };

    fetchTodayFood();
    const foodInterval = setInterval(fetchTodayFood, 2 * 60 * 60 * 1000);
    return () => clearInterval(foodInterval);
  }, []);

  const handleTickerClick = () => {
    const input = window.prompt('Syötä vierivä teksti alareunaan (jätä tyhjäksi poistaaksesi):', customTicker);
    if (input !== null) {
      localStorage.setItem('customTickerText', input);
      setCustomTicker(input);
    }
  };

  return (
    <section className="hero" ref={heroRef}>
      <div className="purple-divider" style={{ position: 'fixed', top: 0, left: 0, width: '100%', maxWidth: '100%', margin: 0, zIndex: 100 }}></div>
      <div className="rapid-section" aria-live="polite">
        <div className="food-time-container">
          <div className="left-column">
            <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%', minHeight: 0 }}>
              <img src={vkyLogo} alt="vky logo" style={{ maxHeight: '100%', maxWidth: '90%', objectFit: 'contain', filter: 'drop-shadow(0 0 10px rgba(22, 163, 74, 0.45))' }} />
            </div>
          </div>

          <div className="middle-column">
              {weather && (
              <div className="rapid-rating rapid-rating-weather">
                <p className="rapid-rating-title" style={{ textAlign: 'center', marginBottom: '0.2rem' }}>Sää - Kajaani</p>
                <div className="weather-main">
                  <i className="fas fa-cloud-sun weather-icon" aria-hidden="true"></i>
                  <span className="weather-temp">{weather.temp}</span>
                </div>
                <div className="weather-details">
                  <span title="Päivän ylin"><i className="fas fa-arrow-up"></i> {weather.high}</span>
                  <span title="Päivän alin"><i className="fas fa-arrow-down"></i> {weather.low}</span>
                  <span title="Tuulen nopeus"><i className="fas fa-wind"></i> {weather.wind}</span>
                  <span title="Sademäärä"><i className="fas fa-tint"></i> {weather.precip}</span>
                </div>
              </div>
            )}

            <div className="rapid-rating rapid-rating-meal">
              {nextMeal.time === '' ? (
                <p className="rapid-rating-title" style={{ textAlign: 'center', margin: 'auto', fontSize: '1.2rem', lineHeight: '1.5' }}>
                  Päivän ruokailut<br/>ruokailtu
                </p>
              ) : (
                <>
                  <p className="rapid-rating-title" style={{ textAlign: 'center', marginBottom: '0.5rem' }}>
                    Seuraava ruokailu: {nextMeal.name}
                  </p>
                  <p className="meal-countdown-time">
                    {nextMeal.time}
                  </p>
                </>
              )}
            </div>

            <div 
              className="rapid-rating rapid-rating-menu staff" 
              onClick={handleTickerClick} 
              style={{ cursor: 'pointer' }} 
              title="Aseta vierivä teksti"
            >
              <p className="rapid-rating-title">Henkilöstö</p>
              <p className="rapid-rating-menu-text">{staffFood}</p>
            </div>
          </div>

          <div className="right-column">
            <div className="rapid-rating rapid-rating-menu varusmiehet">
              <p className="rapid-rating-title">Varusmiehet</p>
              <p className="rapid-rating-menu-text">{todayFood}</p>
            </div>
          </div>
        </div>
      </div>
      
      {customTicker && (
        <div className="bottom-ticker-wrap">
          <span className="bottom-ticker-text">{customTicker}</span>
        </div>
      )}
    </section>
  );
}

export default Hero;