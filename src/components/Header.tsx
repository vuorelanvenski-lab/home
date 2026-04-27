import React, { useState, useEffect } from 'react';

interface HeaderProps {
  onNavigate: (page: 'home') => void;
  currentPage: 'home';
}

function Header({ onNavigate, currentPage }: HeaderProps) {
  const [countdown, setCountdown] = useState<string>('Loading...');
  const [lomaTj, setLomaTj] = useState<string>('Loading...');
  const [nextBatchTj, setNextBatchTj] = useState<string>('Loading...');

  const handleTjBatchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const intakeDateStr = e.target.value;
    if (intakeDateStr) {
      const intakeDate = new Date(`${intakeDateStr}T00:00:00`);
      intakeDate.setDate(intakeDate.getDate() + 254); // Palvelusaika on 255 päivää, eli lisätään 254
      localStorage.setItem('tj_target_date', intakeDate.toISOString());
      
      const now = new Date();
      const diffMs = intakeDate.getTime() - now.getTime();
      setCountdown(`${Math.ceil(diffMs / (1000 * 60 * 60 * 24))}`);
    }
  };

  const handleLomaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const date = e.target.value;
    if (date) {
      localStorage.setItem('nextLomaDate', date);
      const now = new Date();
      const nextLomaDate = new Date(`${date}T16:00:00`);
      const diffLomaMs = nextLomaDate.getTime() - now.getTime();
      setLomaTj(diffLomaMs <= 0 ? '0' : `${Math.ceil(diffLomaMs / (1000 * 60 * 60 * 24))}`);
    }
  };

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      
      // TJ logic: read target date from localStorage
      const storedTj = localStorage.getItem('tj_target_date');
      const targetDate = storedTj ? new Date(storedTj) : new Date('2026-09-16T00:00:00');
      const diffMs = targetDate.getTime() - now.getTime();

      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      setCountdown(`${days}`);

      // Loma TJ logic: read from localStorage
      const nextLomaStored = localStorage.getItem('nextLomaDate');
      if (nextLomaStored) {
        const nextLomaDate = new Date(`${nextLomaStored}T16:00:00`);
        const diffLomaMs = nextLomaDate.getTime() - now.getTime();
        setLomaTj(diffLomaMs <= 0 ? '0' : `${Math.ceil(diffLomaMs / (1000 * 60 * 60 * 24))}`);
      } else {
        setLomaTj('?');
      }

      // Next batch logic
      const intakeDates = ['2026-01-05T00:00:00', '2026-07-06T00:00:00', '2027-01-04T00:00:00', '2027-07-05T00:00:00', '2028-01-03T00:00:00'];
      const upcomingBatches = intakeDates.map(d => new Date(d)).filter(d => d.getTime() >= now.getTime());
      if (upcomingBatches.length > 0) {
        const diffBatchMs = upcomingBatches[0].getTime() - now.getTime();
        setNextBatchTj(`${Math.ceil(diffBatchMs / (1000 * 60 * 60 * 24))}`);
      } else {
        setNextBatchTj('?');
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 60000);

    return () => clearInterval(interval);
  }, []);

  return (
    <header className="main-header">
      <div className="header-left" style={{ flex: 1 }}></div>
      
      <div className="header-stats-container" style={{ flex: 3 }}>
        <div className="header-stat-item" title="Valitse saapumiserä" style={{ position: 'relative' }}>
          <select 
            onChange={handleTjBatchChange}
            defaultValue=""
            style={{
              position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
              opacity: 0, cursor: 'pointer', appearance: 'none'
            }}
          >
            <option value="" disabled>Valitse saapumiserä</option>
            <option value="2026-01-05">1/26</option>
            <option value="2026-07-06">2/26</option>
            <option value="2027-01-04">1/27</option>
            <option value="2027-07-05">2/27</option>
            <option value="2028-01-03">1/28</option>
          </select>
          <span className="header-stat-value">{countdown} <i className="fas fa-hourglass-half" aria-hidden="true"></i></span>
          <span className="header-stat-label">TJ</span>
        </div>
        
        <span className="header-divider">|</span>
        
        <div className="header-stat-item" title="Aseta seuraava loma" style={{ position: 'relative' }}>
          <input 
            type="date" 
            defaultValue={localStorage.getItem('nextLomaDate') || ''}
            onChange={handleLomaChange}
            onClick={(e) => {
              try { (e.target as any).showPicker(); } catch (err) {}
            }}
            style={{
              position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
              opacity: 0, cursor: 'pointer'
            }}
          />
          <span className="header-stat-value">{lomaTj} <i className="fas fa-business-time" aria-hidden="true"></i></span>
          <span className="header-stat-label">Loma TJ</span>
        </div>
        
        <span className="header-divider">|</span>
        
        <div className="header-stat-item" title="Seuraava saapumiserä">
          <span className="header-stat-value">{nextBatchTj} <i className="fas fa-user-clock" aria-hidden="true"></i></span>
          <span className="header-stat-label">Uudet mosat TJ</span>
        </div>
        
      </div>
      
      <div style={{ flex: 1 }}></div>
    </header>
  );
}

export default Header;