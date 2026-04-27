import React, { useState } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import './App.css';

function App() {
  const [currentPage, setCurrentPage] = useState<'home'>('home');

  return (
    <>
      <div className="App">
        <Header onNavigate={() => setCurrentPage('home')} currentPage={currentPage} />
        <Hero />
      </div>
    </>
  );
}

export default App;