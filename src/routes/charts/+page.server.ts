import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// Explore starts with the charts of this page
export const load: PageServerLoad = () => {
  redirect(301, "/explore");
};
