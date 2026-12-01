import type { FormTemplates, FormVersion, PublishFormPayload } from "~/types/application-form";

const api = () => {
	const config = useRuntimeConfig();

	return {
		baseURL: config.public.baseUrl as string,
		credentials: "include" as const,
	};
};

/* =========================
	 GET STARTER TEMPLATES
========================= */

// GET /api/v1/application-forms/templates
function templates(): Promise<FormTemplates> {
	return $fetch("/api/v1/application-forms/templates", {
		...api(),
		method: "GET",
	});
}

/* =========================
	 GET PUBLISHED VERSIONS
========================= */

// GET /api/v1/application-forms?offeringId=...
function index(offeringId: string): Promise<{ data: FormVersion[] }> {
	return $fetch("/api/v1/application-forms", {
		...api(),
		method: "GET",
		query: {
			offeringId,
		},
	});
}

/* =========================
	 GET SPECIFIC VERSION
========================= */

// GET /api/v1/application-forms/:id
function show(id: string): Promise<FormVersion> {
	return $fetch(`/api/v1/application-forms/${id}`, {
		...api(),
		method: "GET",
	});
}

/* =========================
	 PUBLISH FORM VERSION
========================= */

// POST /api/v1/application-forms
// Admin and personnel only.
function publish(body: PublishFormPayload): Promise<FormVersion> {
	return $fetch("/api/v1/application-forms", {
		...api(),
		method: "POST",
		body,
		retry: 0,
	});
}

export const applicationFormService = {
	templates,
	index,
	show,
	publish,
};
