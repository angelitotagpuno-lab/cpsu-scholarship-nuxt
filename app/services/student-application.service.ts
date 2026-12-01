import type { Application, CreateApplicationPayload } from "~/types/application";

const api = () => {
	const config = useRuntimeConfig();

	return {
		baseURL: config.public.baseUrl as string,
		credentials: "include" as const,
	};
};

/* =========================
	 SUBMIT APPLICATION
========================= */

// POST /api/v1/applications
function store(body: CreateApplicationPayload): Promise<Application> {
	return $fetch("/api/v1/applications", {
		...api(),
		method: "POST",
		retry: 0,
		body,
	});
}

export const studentApplicationService = {
	store,
};
