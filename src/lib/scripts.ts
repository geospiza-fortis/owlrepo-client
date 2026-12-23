// Large libraries that only some pages need, so load them on first use
const scripts = new Map<string, Promise<unknown>>();

function loadScript(src: string): Promise<unknown> {
  let loaded = scripts.get(src);
  if (!loaded) {
    loaded = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        // try again the next time
        scripts.delete(src);
        script.remove();
        reject(new Error(`could not load ${src}`));
      };
      document.head.append(script);
    });
    scripts.set(src, loaded);
  }
  return loaded;
}

export async function loadPlotly() {
  await loadScript("https://cdn.plot.ly/plotly-cartesian-3.4.0.min.js");
  return window.Plotly;
}

const HEATMAP = "https://cdn.jsdelivr.net/cal-heatmap/3.3.10/cal-heatmap";

export async function loadCalHeatMap() {
  if (!document.querySelector(`link[href="${HEATMAP}.css"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `${HEATMAP}.css`;
    document.head.append(link);
  }
  // this version of cal-heatmap needs D3 v3 to be loaded first
  await loadScript("https://d3js.org/d3.v3.min.js");
  await loadScript(`${HEATMAP}.min.js`);
  return window.CalHeatMap;
}
