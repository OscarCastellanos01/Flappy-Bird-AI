import React from 'react';
import GameCanvas from './components/GameCanvas';

function App() {
  return (
    <div className="w-screen h-screen bg-black flex flex-col items-center justify-center font-sans">
      <GameCanvas />
      <div className="absolute bottom-4 text-gray-500 text-xs font-mono opacity-50">
        Press SPACE or TAP to Flap
      </div>
    </div>
  );
}

export default App;
