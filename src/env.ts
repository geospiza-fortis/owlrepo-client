import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
  PROJECT_ID: { static: true },
  TAURI_MODE: { static: true },
  PUBLIC_OWLREPO_URL: { public: true, static: true },
  SQL_URL: {
    description: "The private service that answers SQL, if there is one",
    schema: (value) => value,
  },
});
