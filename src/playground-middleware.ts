/**
 * Playground middleware wrapper.
 *
 * EmDash's stock playground user omits `createdAt`. Private plugin routes call
 * `toRouteCallerInfo(user)`, which does `user.createdAt.toISOString()` and
 * throws — Astro turns that into a 302 → /404 ("Request failed" in Freeform admin).
 */
import { onRequest as playgroundOnRequest } from "@emdash-cms/cloudflare/db/playground-middleware";
import { defineMiddleware } from "astro:middleware";

const PLAYGROUND_CREATED_AT = "1970-01-01T00:00:00.000Z";

export const onRequest = defineMiddleware(async (context, next) => {
	return playgroundOnRequest(context, async () => {
		const user = context.locals.user as { createdAt?: string | Date } | undefined;
		if (user && user.createdAt == null) {
			Object.assign(user, { createdAt: PLAYGROUND_CREATED_AT });
		}
		return next();
	});
});
