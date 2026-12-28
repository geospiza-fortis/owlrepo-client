import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// Items replaced this page. This is temporary, so that browsers do not remember
// it and the page could come back.
export const load: PageServerLoad = () => {
  redirect(302, "/items?sort=search_item_timestamp&dir=desc");
};
