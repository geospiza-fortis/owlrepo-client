// Scripts that are loaded from other sites, see lib/scripts.ts
declare global {
  interface Window {
    Plotly: any;
    CalHeatMap: any;
  }
}

export {};
