"use client";

import { useState } from "react";

export default function WeatherDashboard() {
  const [temperature, setTemperature] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // --- 1. THE UTILITY FUNCTION ---
  const fetchLiveNasaData = async () => {
    // We fetch the last 20 days just to be safe, because NASA sometimes 
    // takes 1-2 days to publish the final validated data for yesterday.
    const today = new Date();
    const startDate = new Date();
    startDate.setDate(today.getDate() - 20);

    const formatDate = (date: Date) => {
      const yyyy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, "0");
      const dd = String(date.getDate()).padStart(2, "0");
      return `${yyyy}${mm}${dd}`;
    };

    const start = formatDate(startDate);
    const end = formatDate(today);

    // NASA API endpoint for Suryapet with our 5 exact training features
    const url = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M,T2M_MAX,T2M_MIN,RH2M,PRECTOTCORR&community=RE&longitude=79.6204&latitude=17.1405&start=${start}&end=${end}&format=JSON`;

    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to fetch historical data from NASA.");
    
    const json = await res.json();
    const params = json.properties.parameter;
    
    // Sort the dates chronologically
    const allDates = Object.keys(params.T2M).sort();

    // Filter out any days where NASA hasn't published the data yet (-999.0)
    const validDates = allDates.filter(date => params.T2M[date] !== -999.0);

    // Grab exactly the 14 most recent valid days
    if (validDates.length < 14) {
      throw new Error("Not enough valid historical data available from NASA.");
    }
    const targetDates = validDates.slice(-14);

    // Map the dates into the exact 2D array format [14 days x 5 features]
    const formattedData = targetDates.map(date => [
      params.T2M[date],
      params.T2M_MAX[date],
      params.T2M_MIN[date],
      params.RH2M[date],
      params.PRECTOTCORR[date]
    ]);

    return formattedData;
  };

  // --- 2. THE MAIN PREDICTION HANDLER ---
  const fetchPrediction = async () => {
    setLoading(true);
    setError(null);

    try {
      // Step A: Get the real 14-day history from NASA
      const realHistoricalData = await fetchLiveNasaData();

      // Step B: Send that data to our local FastAPI Model
      const response = await fetch("https://srpt-weather-api.onrender.com/predict", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ data: realHistoricalData }),
      });

      if (!response.ok) {
        throw new Error("Failed to connect to the local Python API.");
      }

      const data = await response.json();
      setTemperature(data.predicted_temperature_celsius);
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex flex-col items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8 relative overflow-hidden">
        
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-blue-500/20 blur-3xl rounded-full pointer-events-none"></div>

        <div className="relative z-10 flex flex-col items-center">
          <h1 className="text-3xl font-bold tracking-tight mb-2 text-white">Suryapet Forecast</h1>
          <p className="text-slate-400 text-sm mb-8 text-center">
            Powered by Custom LSTM Neural Network
          </p>

          <div className="h-40 flex flex-col items-center justify-center w-full bg-slate-950/50 rounded-xl border border-slate-800 mb-8 p-4">
            {loading ? (
              <div className="flex flex-col items-center gap-4">
                <div className="animate-pulse flex space-x-2 items-center">
                  <div className="h-3 w-3 bg-blue-500 rounded-full animate-bounce"></div>
                  <div className="h-3 w-3 bg-blue-500 rounded-full animate-bounce delay-75"></div>
                  <div className="h-3 w-3 bg-blue-500 rounded-full animate-bounce delay-150"></div>
                </div>
                <span className="text-xs text-slate-500">Fetching NASA telemetry & running inference...</span>
              </div>
            ) : temperature !== null ? (
              <div className="text-center animate-in fade-in zoom-in duration-500">
                <span className="text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-300">
                  {temperature}°C
                </span>
                <p className="text-slate-400 text-sm mt-2 font-medium">Predicted Temp for Tomorrow</p>
              </div>
            ) : error ? (
              <p className="text-red-400 text-sm text-center font-medium px-2">{error}</p>
            ) : (
              <p className="text-slate-500 text-sm font-medium">Awaiting Data...</p>
            )}
          </div>

          <button
            onClick={fetchPrediction}
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(37,99,235,0.3)] hover:shadow-[0_0_25px_rgba(37,99,235,0.5)] active:scale-95"
          >
            {loading ? "Processing..." : "Generate Live Forecast"}
          </button>
        </div>
      </div>
    </main>
  );
}