// Scripts that are loaded from other sites, see app.html and lib/scripts.js
declare global {
  function gtag(...args: unknown[]): void;
  interface Window {
    Plotly: any;
    CalHeatMap: any;
  }
}

export {};
