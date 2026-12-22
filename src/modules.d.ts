declare module "*.svx" {
  const component: import("svelte").Component;
  export default component;
}

declare module "tabulator-tables";
