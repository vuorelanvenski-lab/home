import React, { useEffect, useRef, useState } from 'react';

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
  const [tj, setTj] = useState<number | null>(null);
  const [pokemon, setPokemon] = useState<{name: string, image: string} | null>(null);
  const [customTicker, setCustomTicker] = useState<string>(localStorage.getItem('customTickerText') || '');
  const [nextMeal, setNextMeal] = useState<{ name: string, time: string }>({ name: 'Ladataan...', time: '--:--:--' });
  const [weather, setWeather] = useState<{ temp: string, high: string, low: string, wind: string, precip: string } | null>(null);
  const [notes, setNotes] = useState<string>(localStorage.getItem('vky_notes') || '');
  const [notesFontSize, setNotesFontSize] = useState<number>(parseFloat(localStorage.getItem('vky_notes_fontSize') || '1.4'));

  useEffect(() => {
    const updateTj = () => {
      const now = new Date();
      const storedTj = localStorage.getItem('tj_target_date');
      const targetDate = storedTj ? new Date(storedTj) : new Date('2026-09-16T00:00:00');
      const diffMs = targetDate.getTime() - now.getTime();
      setTj(Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    };
    updateTj();
    const interval = setInterval(updateTj, 60000);
    return () => clearInterval(interval);
  }, []);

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
        // Kello 16:00 jälkeen aletaan laskemaan huomisen lounasta
        target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 11, 0, 0);
        mealName = 'Lounas';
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
    if (tj === null || tj <= 0) {
      setPokemon(null);
      return;
    }
    const fetchPokemon = async () => {
      try {
        const res = await fetchWithFallback(`https://pokeapi.co/api/v2/pokemon/${tj}`);
        const data = await res.json();
        setPokemon({
          name: data.name,
          image: data.sprites.other['official-artwork'].front_default || data.sprites.front_default
        });
      } catch (err) {
        console.error('Failed to fetch Pokémon', err);
      }
    };
    fetchPokemon();
  }, [tj]);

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

  const handlePokemonClick = () => {
    const input = window.prompt('Syötä vierivä teksti alareunaan (jätä tyhjäksi poistaaksesi):', customTicker);
    if (input !== null) {
      localStorage.setItem('customTickerText', input);
      setCustomTicker(input);
    }
  };

  const handleNotesChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const target = e.target;
    let val = target.value;
    const start = target.selectionStart;

    const textBeforeCursor = val.substring(0, start);
    const lineStart = textBeforeCursor.lastIndexOf('\n') + 1;
    const currentLineBeforeCursor = textBeforeCursor.substring(lineStart);

    // Word-tyyppinen formatointi: Vain jos käyttäjä juuri kirjoitti välilyönnin viivan perään rivin alussa
    if (/^\s*-\s$/.test(currentLineBeforeCursor)) {
      const newTextBeforeCursor = textBeforeCursor.substring(0, lineStart) + currentLineBeforeCursor.replace('-', '•');
      val = newTextBeforeCursor + val.substring(start);
      setNotes(val);
      localStorage.setItem('vky_notes', val);
      setTimeout(() => { target.selectionStart = target.selectionEnd = newTextBeforeCursor.length; }, 0);
    } else {
      setNotes(val);
      localStorage.setItem('vky_notes', val);
    }
  };

  const handleNotesKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      const target = e.target as HTMLTextAreaElement;
      const start = target.selectionStart;
      const value = target.value;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const currentLine = value.substring(lineStart, start);

      // Etsitään pallura (•) tai viiva (-) rivin alusta
      const bulletMatch = currentLine.match(/^(\s*[•-]\s+)/);
      
      if (bulletMatch) {
        e.preventDefault();
        const bullet = bulletMatch[1];
        
        // Jos rivillä on pelkkä pallura ja painetaan enter, poistetaan pallura
        if (currentLine === bullet) {
          const newValue = value.substring(0, lineStart) + value.substring(start);
          setNotes(newValue);
          localStorage.setItem('vky_notes', newValue);
          setTimeout(() => { target.selectionStart = target.selectionEnd = lineStart; }, 0);
        } else {
          // Jatketaan listaa automaattisesti seuraavalle riville
          const newValue = value.substring(0, start) + '\n' + bullet + value.substring(start);
          setNotes(newValue);
          localStorage.setItem('vky_notes', newValue);
          setTimeout(() => { target.selectionStart = target.selectionEnd = start + 1 + bullet.length; }, 0);
        }
      }
    }
  };

  const toggleBullet = () => {
    const textarea = document.querySelector('.notes-textarea') as HTMLTextAreaElement;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const value = textarea.value;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const newValue = value.substring(0, lineStart) + '• ' + value.substring(lineStart);
    setNotes(newValue);
    localStorage.setItem('vky_notes', newValue);
    setTimeout(() => { textarea.focus(); textarea.selectionStart = textarea.selectionEnd = start + 2; }, 0);
  };

  const handleIncreaseFont = () => {
    const newSize = Math.min(notesFontSize + 0.2, 3.0);
    setNotesFontSize(newSize);
    localStorage.setItem('vky_notes_fontSize', newSize.toString());
  };

  const handleDecreaseFont = () => {
    const newSize = Math.max(notesFontSize - 0.2, 0.8);
    setNotesFontSize(newSize);
    localStorage.setItem('vky_notes_fontSize', newSize.toString());
  };

  return (
    <section className="hero" ref={heroRef}>
      <div className="purple-divider" style={{ position: 'fixed', top: 0, left: 0, width: '100%', maxWidth: '100%', margin: 0, zIndex: 100 }}></div>
      <div className="rapid-section" aria-live="polite">
        <div className="food-time-container">
          <div className="left-column">
            <div className="rapid-rating rapid-rating-menu">
              <p className="rapid-rating-title">Varusmiehet</p>
              <p className="rapid-rating-menu-text">{todayFood}</p>
            </div>
            
            <div className="rapid-rating rapid-rating-menu staff">
              <p className="rapid-rating-title">Henkilöstö</p>
              <p className="rapid-rating-menu-text">{staffFood}</p>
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
              <p className="rapid-rating-title" style={{ textAlign: 'center', marginBottom: '0.5rem' }}>
                Seuraava ruokailu: {nextMeal.name}
              </p>
              <p className="meal-countdown-time">
                {nextMeal.time}
              </p>
            </div>

            {pokemon && (
              <div 
                className="rapid-rating rapid-rating-pokemon" 
                onClick={handlePokemonClick} 
                style={{ cursor: 'pointer' }} 
                title="Aseta vierivä teksti"
              >
                <p className="rapid-rating-title" style={{ textAlign: 'center', marginBottom: 0 }}>Päivän Pokémon - #{tj}</p>
                <img src={pokemon.image} alt={pokemon.name} className="pokemon-image" />
                <p className="pokemon-name-animate">
                  {pokemon.name}
                </p>
              </div>
            )}
          </div>

          <div className="right-column">
            <div className="rapid-rating rapid-rating-notes">
              <div className="notes-header">
                <p className="rapid-rating-title" style={{ marginBottom: 0, textAlign: 'left' }}>Muistio</p>
                <div className="notes-tools">
                  <button className="notes-tool-btn" onClick={handleDecreaseFont} title="Pienennä tekstiä" style={{ fontWeight: 'bold' }}>
                    A-
                  </button>
                  <button className="notes-tool-btn" onClick={handleIncreaseFont} title="Suurenna tekstiä" style={{ fontWeight: 'bold' }}>
                    A+
                  </button>
                  <button className="notes-tool-btn" onClick={toggleBullet} title="Lisää lista">
                    <i className="fas fa-list-ul"></i>
                  </button>
                </div>
              </div>
              <textarea 
                className="notes-textarea"
                value={notes}
                onChange={handleNotesChange}
                onKeyDown={handleNotesKeyDown}
                placeholder="Kirjoita muistiinpanoja tähän..."
                style={{ fontSize: `${notesFontSize}rem` }}
              />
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