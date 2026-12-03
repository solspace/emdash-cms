/**
 * Human demo gallery — independent of Freeform "List for AI agents".
 *
 * Agent discovery uses list-public-forms (opt-in). The public showcase must
 * still work when that flag is off, so the live demo loads curated handles
 * via public get-form. The passwordless playground lists every form in the
 * session via authenticated list-forms instead.
 *
 * Playground DBs are per-session Durable Objects keyed by the
 * `emdash_playground` cookie. Internal fetches must forward that cookie or
 * they hit an empty session (homepage lists forms, /forms/[handle] 404s).
 */

export type DemoForm = {
	id: string;
	handle: string;
	name: string;
	fieldCount?: number;
	cardColor?: string | null;
	description?: string | null;
};

/** Handles shown on the curated Freeform demo homepage /forms browser. */
export const DEMO_FORM_HANDLES = [
	"contact",
	"job_application",
	"support_ticket",
	"event_rsvp",
	"newsletter_signup",
] as const;

type FetcherLike = { fetch: typeof fetch };

export type DemoFormsRequestOptions = {
	request?: Request;
	locals?: App.Locals;
};

function sessionHeaders(request?: Request, extra?: HeadersInit): Headers {
	const headers = new Headers(extra);
	const cookie = request?.headers.get("cookie");
	if (cookie) headers.set("cookie", cookie);
	return headers;
}

function fieldCountFromRows(rows: unknown): number {
	if (!Array.isArray(rows)) return 0;
	return rows.reduce((n, row) => {
		const fields =
			row && typeof row === "object" && "fields" in row
				? (row as { fields?: unknown }).fields
				: null;
		return n + (Array.isArray(fields) ? fields.length : 0);
	}, 0);
}

function unwrapForm(json: unknown): Record<string, unknown> | null {
	if (!json || typeof json !== "object") return null;
	const body = json as { success?: boolean; data?: Record<string, unknown> };
	if (body.data && typeof body.data === "object") return body.data;
	if ("handle" in body || "name" in body) return body as Record<string, unknown>;
	return null;
}

/** Load one form for public display / embed (no agentDiscoverable required). */
export async function fetchPublicForm(
	origin: string,
	fetcher: FetcherLike,
	handle: string,
	options: DemoFormsRequestOptions = {},
): Promise<DemoForm | null> {
	try {
		const res = await fetcher.fetch(
			`${origin}/_emdash/api/plugins/freeform/get-form?id=${encodeURIComponent(handle)}`,
			{ headers: sessionHeaders(options.request) },
		);
		if (!res.ok) return null;
		const data = unwrapForm(await res.json());
		if (!data || typeof data.handle !== "string" || typeof data.name !== "string") {
			return null;
		}
		return {
			id: typeof data.id === "string" ? data.id : handle,
			handle: data.handle,
			name: data.name,
			fieldCount: fieldCountFromRows(data.rows),
			cardColor: typeof data.cardColor === "string" ? data.cardColor : null,
			description: typeof data.description === "string" ? data.description : null,
		};
	} catch {
		return null;
	}
}

/** Forms for the curated live-demo gallery (skips missing handles). */
export async function fetchDemoForms(
	origin: string,
	fetcher: FetcherLike,
	handles: readonly string[] = DEMO_FORM_HANDLES,
	options: DemoFormsRequestOptions = {},
): Promise<DemoForm[]> {
	const out: DemoForm[] = [];
	for (const handle of handles) {
		const form = await fetchPublicForm(origin, fetcher, handle, options);
		if (form) out.push(form);
	}
	return out;
}

function isPlaygroundLocals(locals: App.Locals | undefined): boolean {
	if (!locals) return false;
	if (locals.__playgroundDb) return true;
	const user = locals.user as { id?: string } | undefined;
	return user?.id === "playground-admin";
}

/**
 * Homepage /forms gallery: every form in a playground session, curated
 * handles on the permanent demo.
 */
export async function fetchGalleryForms(
	origin: string,
	fetcher: FetcherLike,
	options: DemoFormsRequestOptions & { request: Request },
): Promise<DemoForm[]> {
	if (isPlaygroundLocals(options.locals)) {
		try {
			const res = await fetcher.fetch(
				`${origin}/_emdash/api/plugins/freeform/list-forms`,
				{
					headers: sessionHeaders(options.request, {
						"X-EmDash-Request": "1",
					}),
				},
			);
			if (res.ok) {
				const json = (await res.json()) as {
					success?: boolean;
					data?: {
						forms?: Array<{
							id?: string;
							handle?: string;
							name?: string;
							fieldCount?: number;
							cardColor?: string | null;
						}>;
					};
				};
				const items = json.data?.forms;
				if (Array.isArray(items)) {
					return items
						.filter(
							(
								f,
							): f is {
								id: string;
								handle: string;
								name: string;
								fieldCount?: number;
								cardColor?: string | null;
							} => typeof f?.handle === "string" && typeof f?.name === "string",
						)
						.map((f) => ({
							id: typeof f.id === "string" ? f.id : f.handle,
							handle: f.handle,
							name: f.name,
							fieldCount: f.fieldCount,
							cardColor: typeof f.cardColor === "string" ? f.cardColor : null,
						}));
				}
			}
		} catch {
			// Fall through to curated handles.
		}
	}
	return fetchDemoForms(origin, fetcher, DEMO_FORM_HANDLES, options);
}
