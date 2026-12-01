import type {
	EligibilityRunDetail,
	EligibilityRunListResponse,
} from "~/types/eligibility-suggestion";

const api = () => {
	const config = useRuntimeConfig();

	return {
		baseURL: config.public.baseUrl as string,
		credentials: "include" as const,
	};
};

/* =========================
	 GENERATE SUGGESTIONS
========================= */

// POST /api/v1/program-offerings/:id/eligibility-suggestions/generate
// Admin and personnel only.
// Offering must be inactive.
// No request body required.

function generate(offeringId: string): Promise<EligibilityRunDetail> {
	return $fetch(`/api/v1/program-offerings/${offeringId}/eligibility-suggestions/generate`, {
		...api(),
		method: "POST",
		retry: 0,
	});
}

/* =========================
	 GET SAVED RUNS
========================= */

// GET /api/v1/program-offerings/:id/eligibility-suggestions/runs

function index(offeringId: string): Promise<EligibilityRunListResponse> {
	return $fetch(`/api/v1/program-offerings/${offeringId}/eligibility-suggestions/runs`, {
		...api(),
		method: "GET",
	});
}

/* =========================
	 GET SPECIFIC RUN
========================= */

// GET /api/v1/program-offerings/:id/eligibility-suggestions/runs/:runId

function show(offeringId: string, runId: string): Promise<EligibilityRunDetail> {
	return $fetch(`/api/v1/program-offerings/${offeringId}/eligibility-suggestions/runs/${runId}`, {
		...api(),
		method: "GET",
	});
}

export const eligibilitySuggestionService = {
	generate,
	index,
	show,
};
