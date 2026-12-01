import type {
	Application,
	ApplicationListResponse,
	ApplicationQuery,
	CreateApplicationPayload,
} from "~/types/application";

const api = () => {
	const config = useRuntimeConfig();

	return {
		baseURL: config.public.baseUrl as string,
		credentials: "include" as const,
	};
};

/* =========================
	 STUDENT APPLICATION
========================= */

// POST /api/v1/applications
function store(body: CreateApplicationPayload): Promise<Application> {
	return $fetch("/api/v1/applications", {
		...api(),
		method: "POST",
		body,
		retry: 0,
	});
}

/* =========================
	 ADMIN APPLICATIONS
========================= */

// GET ALL APPLICATIONS
function index(params: ApplicationQuery = {}): Promise<ApplicationListResponse> {
	return $fetch("/api/v1/applications", {
		...api(),
		method: "GET",
		query: params,
	});
}

// GET APPLICATION BY ID
function show(id: string): Promise<Application> {
	return $fetch(`/api/v1/applications/${id}`, {
		...api(),
		method: "GET",
	});
}

// ACCEPT APPLICATION
function accept(id: string): Promise<Application> {
	return $fetch(`/api/v1/applications/${id}/accept`, {
		...api(),
		method: "POST",
		retry: 0,
	});
}

// REJECT APPLICATION
// Existing endpoint retained for compatibility.
function reject(id: string): Promise<unknown> {
	return $fetch(`/api/v1/applications/${id}/reject`, {
		...api(),
		method: "POST",
		retry: 0,
	});
}

// ACCEPT MULTIPLE APPLICATIONS
function acceptMultiple(ids: string[]): Promise<{ data: Application[] }> {
	return $fetch("/api/v1/applications/accept", {
		...api(),
		method: "POST",
		retry: 0,
		body: {
			ids,
		},
	});
}

// DELETE APPLICATION
// Existing endpoint retained for compatibility.
function destroy(id: string): Promise<unknown> {
	return $fetch(`/api/v1/applications/${id}`, {
		...api(),
		method: "DELETE",
		retry: 0,
	});
}

/* =========================
	 COMPATIBILITY METHOD
========================= */

// Supports existing components that call updateStatus.
// The new API does not provide a general PATCH endpoint.
function updateStatus(
	id: string,
	body: {
		status: "approved" | "rejected";
		reason?: string;
	},
): Promise<unknown> {
	if (body.status === "approved") {
		return accept(id);
	}

	return reject(id);
}

export const applicationService = {
	store,
	index,
	show,
	accept,
	reject,
	acceptMultiple,
	destroy,
	updateStatus,
};
